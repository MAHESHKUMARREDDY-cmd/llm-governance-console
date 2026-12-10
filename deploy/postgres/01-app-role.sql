-- Non-superuser application role for the backends.
--
-- Why: PostgreSQL superusers bypass row-level security unconditionally, and
-- the compose POSTGRES_USER bootstrap user is a superuser. Backends must
-- therefore connect as this role (DATABASE_URL user "govapp") for the
-- policies in rls.sql to enforce anything. The bootstrap superuser stays
-- the migrator/admin used by rls-init only.
--
-- Run as superuser against the application database (schema grants are
-- per-database), e.g. by the rls-init compose service:
--   psql "$ADMIN_DATABASE_URL" -v ON_ERROR_STOP=1 \
--        -v app_password="$GOVAPP_PASSWORD" -f deploy/postgres/01-app-role.sql
-- Idempotent: CREATE ROLE is skipped when the role already exists; the
-- ALTER ROLE always re-asserts the password/flags (rotates the dev secret).

SELECT format('CREATE ROLE govapp LOGIN PASSWORD %L', :'app_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'govapp') \gexec

ALTER ROLE govapp WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'app_password';

-- Let govapp create the application tables on first backend startup
-- (Base.metadata.create_all), after which it owns them and FORCE ROW LEVEL
-- SECURITY in rls.sql applies to it as owner.
GRANT CREATE, USAGE ON SCHEMA public TO govapp;
