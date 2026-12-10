-- PostgreSQL row-level security for partner tenancy (defense in depth).
--
-- Application enforcement (membership checks in backend/app/main.py) is the
-- authority; these policies are the backstop so a missed WHERE clause or a
-- future unscoped query still cannot cross tenant boundaries.
--
-- Context is transaction-local, set by _rls_context() via
--   SELECT set_config('app.tenant_id', '<id>', true)
--   SELECT set_config('app.subject',   '<sub>', true)
--   SELECT set_config('app.bypass_rls', 'on',  true)   -- internal tenant admin
-- Unset context fails closed: current_setting(..., true) yields NULL/'' and
-- every predicate below is false (except the explicit bypass).
--
-- Apply AFTER Base.metadata.create_all() has created the tables, e.g. as the
-- Postgres container init script (docker-entrypoint-initdb.d/) or manually:
--   psql "$DATABASE_URL" -f deploy/postgres/rls.sql
-- The script is idempotent: policies are dropped and recreated, and RLS is
-- re-enabled. FORCE ROW LEVEL SECURITY makes the policies apply to the table
-- owner (the app role) as well, which is required because SQLAlchemy connects
-- as the owner in the default compose setup. Note superusers bypass RLS
-- unconditionally even with FORCE, so the backends must connect as the
-- non-superuser govapp role from 01-app-role.sql — not as the POSTGRES_USER
-- bootstrap superuser (which is reserved for rls-init migrations).

BEGIN;

-- partner_tenants: a partner sees a tenant row only when the transaction is
-- bound to that tenant, or when listing "my tenants" (subject bound, tenant
-- unbound) and an active membership row links them.
ALTER TABLE partner_tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_tenants FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS partner_tenants_tenant_isolation ON partner_tenants;
CREATE POLICY partner_tenants_tenant_isolation ON partner_tenants
    FOR ALL
    USING (
        coalesce(current_setting('app.bypass_rls', true), '') = 'on'
        OR id::text = coalesce(current_setting('app.tenant_id', true), '')
        OR EXISTS (
            SELECT 1 FROM tenant_memberships m
            WHERE m.tenant_id = partner_tenants.id
              AND m.subject = coalesce(current_setting('app.subject', true), '')
              AND m.is_active
        )
    )
    WITH CHECK (
        coalesce(current_setting('app.bypass_rls', true), '') = 'on'
        OR id::text = coalesce(current_setting('app.tenant_id', true), '')
        OR EXISTS (
            SELECT 1 FROM tenant_memberships m
            WHERE m.tenant_id = partner_tenants.id
              AND m.subject = coalesce(current_setting('app.subject', true), '')
              AND m.is_active
        )
    );

-- tenant_memberships: bound-tenant transactions see only that tenant's rows;
-- unbound (list-my-tenants) transactions see only the caller's own rows.
-- The predicate uses only session settings, never a subquery on this table,
-- so Postgres cannot recurse.
ALTER TABLE tenant_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_memberships FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_memberships_tenant_isolation ON tenant_memberships;
CREATE POLICY tenant_memberships_tenant_isolation ON tenant_memberships
    FOR ALL
    USING (
        coalesce(current_setting('app.bypass_rls', true), '') = 'on'
        OR tenant_id::text = coalesce(current_setting('app.tenant_id', true), '')
        OR (
            coalesce(current_setting('app.tenant_id', true), '') = ''
            AND coalesce(current_setting('app.subject', true), '') <> ''
            AND subject = current_setting('app.subject', true)
        )
    )
    WITH CHECK (
        coalesce(current_setting('app.bypass_rls', true), '') = 'on'
        OR tenant_id::text = coalesce(current_setting('app.tenant_id', true), '')
        OR (
            coalesce(current_setting('app.tenant_id', true), '') = ''
            AND coalesce(current_setting('app.subject', true), '') <> ''
            AND subject = current_setting('app.subject', true)
        )
    );

-- access_audit_events: partner sessions may only read/write their bound
-- tenant's events; NULL-tenant rows (internal grants) stay internal-only.
ALTER TABLE access_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE access_audit_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS access_audit_events_tenant_isolation ON access_audit_events;
CREATE POLICY access_audit_events_tenant_isolation ON access_audit_events
    FOR ALL
    USING (
        coalesce(current_setting('app.bypass_rls', true), '') = 'on'
        OR tenant_id::text = coalesce(current_setting('app.tenant_id', true), '')
    )
    WITH CHECK (
        coalesce(current_setting('app.bypass_rls', true), '') = 'on'
        OR tenant_id::text = coalesce(current_setting('app.tenant_id', true), '')
    );

-- role_assignments: internal-only table. Partner deployments never set the
-- bypass, so partner processes cannot read or write grants even if a future
-- route queried this table.
ALTER TABLE role_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_assignments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS role_assignments_internal_only ON role_assignments;
CREATE POLICY role_assignments_internal_only ON role_assignments
    FOR ALL
    USING (coalesce(current_setting('app.bypass_rls', true), '') = 'on')
    WITH CHECK (coalesce(current_setting('app.bypass_rls', true), '') = 'on');

-- Application-role grants. The backends connect as the non-superuser
-- "govapp" role (see 01-app-role.sql; superusers bypass RLS). When govapp
-- created the tables it already owns them and these grants are redundant;
-- they cover deployments where the migrator created the tables instead.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'govapp') THEN
        EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON partner_tenants, tenant_memberships, role_assignments, access_audit_events TO govapp';
        EXECUTE 'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO govapp';
    END IF;
END $$;

COMMIT;
