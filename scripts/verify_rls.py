"""Live verification of partner RLS against a real PostgreSQL.

Flow mirrors ``docker compose --profile postgres``:
  superuser creates database -> 01-app-role.sql (govapp role) ->
  backend create_all as govapp -> rls.sql as superuser ->
  seed via app models with bypass -> direct-SQL policy checks as govapp ->
  partner endpoint checks through the FastAPI app.

Modes:
  * CI/external: set VERIFY_ADMIN_URL to a superuser connection string for
    the maintenance database (e.g. a GitHub Actions postgres service) and
    ensure the ``psql`` client is on PATH.
  * Local embedded: leave it unset and the embedded-postgres package starts
    a throwaway server (not available everywhere; see the rls-verify
    workflow for the supported path).

Exits non-zero if any check fails. Run from the repo root, e.g.:
  VERIFY_ADMIN_URL=postgresql://postgres:postgres@localhost:5432/postgres \
    python scripts/verify_rls.py
"""

import os
import shutil
import subprocess
import sys
import tempfile
import traceback
from pathlib import Path
from urllib.parse import urlparse

REPO = Path(__file__).resolve().parents[1]
BACKEND = REPO / "backend"
APP_PASSWORD = "govapppw"
PARTNER_TOKEN = "verify-partner-token"
PORT_HINT = 55433

results = []


def check(name, condition, detail=""):
    results.append((name, bool(condition), detail))
    print(f"[{'PASS' if condition else 'FAIL'}] {name} {detail}".rstrip())


def conn_kwargs(uri, *, user=None, dbname=None, password=None):
    parsed = urlparse(uri)
    kwargs = {
        "host": parsed.hostname or "localhost",
        "port": parsed.port or PORT_HINT,
        "user": user or parsed.username,
        "dbname": dbname or (parsed.path or "/postgres").lstrip("/"),
    }
    pw = password or parsed.password
    if pw:
        kwargs["password"] = pw
    return kwargs


def main():
    import psycopg2

    external_uri = os.getenv("VERIFY_ADMIN_URL", "")
    pgdata = None
    srv = None
    try:
        if external_uri:
            admin_uri = external_uri if external_uri.endswith("/postgres") or "dbname=" in external_uri else external_uri
            print(f"external PostgreSQL mode: {admin_uri.split('@')[-1]}")
        else:
            pgdata = Path(tempfile.mkdtemp(prefix="rls_verify_pg_"))
            from embedded_postgres import get_server

            srv = get_server(pgdata)
            admin_uri = srv.get_uri("postgres")
            print(f"embedded postgres uri (postgres db): {admin_uri}")
        superuser = urlparse(admin_uri).username or "postgres"

        admin = psycopg2.connect(**conn_kwargs(admin_uri))
        admin.autocommit = True
        with admin.cursor() as cur:
            cur.execute("SELECT 1 FROM pg_database WHERE datname = 'governance'")
            if not cur.fetchone():
                cur.execute("CREATE DATABASE governance")
        print("database 'governance' ready")

        if external_uri:
            psql_exe = shutil.which("psql")
            check("psql client on PATH", bool(psql_exe), str(psql_exe))
            if not psql_exe:
                raise RuntimeError("psql not found; install postgresql-client")
        else:
            import embedded_postgres as epmod

            psql_candidates = list(Path(epmod.__file__).parent.rglob("psql.exe"))
            check("bundled psql.exe found", bool(psql_candidates), str(psql_candidates[:1]))
            psql_exe = str(psql_candidates[0])

        def run_psql(sql_file, dbname, extra_vars=None):
            base = conn_kwargs(admin_uri, user=superuser, dbname=dbname)
            cmd = [psql_exe, "-h", str(base["host"]), "-p", str(base["port"]),
                   "-U", base["user"], "-d", dbname, "-v", "ON_ERROR_STOP=1"]
            for key, value in (extra_vars or {}).items():
                cmd += ["-v", f"{key}={value}"]
            cmd += ["-f", str(sql_file)]
            env = {**os.environ}
            if base.get("password"):
                env["PGPASSWORD"] = base["password"]
            proc = subprocess.run(cmd, capture_output=True, text=True, env=env, timeout=120)
            if proc.returncode != 0:
                print(proc.stdout)
                print(proc.stderr, file=sys.stderr)
                raise RuntimeError(f"psql failed for {sql_file}: {proc.returncode}")
            return proc.stdout

        run_psql(REPO / "deploy/postgres/01-app-role.sql", "governance",
                 {"app_password": APP_PASSWORD})
        print("01-app-role.sql applied (govapp role created)")

        host = urlparse(admin_uri).hostname or "localhost"
        port = urlparse(admin_uri).port or PORT_HINT
        os.environ["DATABASE_URL"] = f"postgresql+psycopg2://govapp:{APP_PASSWORD}@{host}:{port}/governance"
        os.environ["AUTH_ENABLED"] = "true"
        os.environ["PARTNER_AUTH_TOKEN"] = PARTNER_TOKEN
        os.environ["OLLAMA_URL"] = "http://localhost:9"  # startup discovery fails fast
        sys.path.insert(0, str(BACKEND))

        from app.main import (
            AccessAuditEvent,
            PartnerRole,
            PartnerTenant,
            RoleAssignment,
            TenantMembership,
            _rls_context,
            engine,
        )
        print(f"app engine dialect: {engine.dialect.name}")
        check("app connected to PostgreSQL as govapp", engine.dialect.name == "postgresql")

        run_psql(REPO / "deploy/postgres/rls.sql", "governance")
        print("rls.sql applied")

        # Confirm RLS actually enabled/forced on the four tables. Use a
        # connection to the governance database itself: the admin connection
        # above is attached to the maintenance database.
        admin_gov = psycopg2.connect(**conn_kwargs(admin_uri, dbname="governance"))
        with admin_gov.cursor() as cur:
            cur.execute(
                "SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class "
                "WHERE relname IN ('partner_tenants','tenant_memberships',"
                "'access_audit_events','role_assignments') ORDER BY relname"
            )
            rows = cur.fetchall()
        admin_gov.close()
        check("RLS enabled+forced on tenant tables",
              len(rows) == 4 and all(r[1] and r[2] for r in rows), str(rows))

        # Seed via the app's own models with an explicit internal bypass.
        from sqlalchemy.orm import Session

        # expire_on_commit=False + capture ids before commit: the bypass is
        # set_config(..., true) (transaction-local), so after COMMIT the
        # context is gone and any attribute refresh would be RLS-filtered.
        with Session(engine, expire_on_commit=False) as session:
            _rls_context(session, bypass=True)
            tenant_a = PartnerTenant(name="RLS Tenant A", slug="rls-a", status="active", created_by="verify")
            tenant_b = PartnerTenant(name="RLS Tenant B", slug="rls-b", status="active", created_by="verify")
            session.add_all([tenant_a, tenant_b])
            session.flush()
            tenant_a_id, tenant_b_id = tenant_a.id, tenant_b.id
            session.add_all([
                TenantMembership(tenant_id=tenant_a.id, subject="partner-token",
                                 partner_role=PartnerRole.TENANT_OWNER, is_active=True),
                TenantMembership(tenant_id=tenant_b.id, subject="partner-b",
                                 partner_role=PartnerRole.TENANT_OWNER, is_active=True),
                AccessAuditEvent(actor_subject="partner-token", action="verify",
                                 resource_type="tenant", tenant_id=tenant_a.id),
                AccessAuditEvent(actor_subject="partner-b", action="verify",
                                 resource_type="tenant", tenant_id=tenant_b.id),
                RoleAssignment(subject="someone", tier="standard_user",
                               scope_type="global", granted_by="verify"),
            ])
            session.commit()
        print(f"seeded tenant A={tenant_a_id} B={tenant_b_id}")

        govapp_uri = f"postgresql://govapp:{APP_PASSWORD}@{host}:{port}/governance"

        def sql_context(tenant_id=None, subject=None, bypass=False):
            conn = psycopg2.connect(**conn_kwargs(govapp_uri))
            cur = conn.cursor()
            if bypass:
                cur.execute("SELECT set_config('app.bypass_rls','on',true)")
            if tenant_id is not None:
                cur.execute("SELECT set_config('app.tenant_id',%s,true)", (str(tenant_id),))
            if subject is not None:
                cur.execute("SELECT set_config('app.subject',%s,true)", (subject,))
            return conn, cur

        def counts(cur):
            out = {}
            for table in ("partner_tenants", "tenant_memberships",
                          "access_audit_events", "role_assignments"):
                cur.execute(f"SELECT count(*) FROM {table}")
                out[table] = cur.fetchone()[0]
            return out

        conn, cur = sql_context()
        c = counts(cur)
        conn.rollback(); conn.close()
        check("no context fails closed (all zero)",
              c == {"partner_tenants": 0, "tenant_memberships": 0,
                    "access_audit_events": 0, "role_assignments": 0}, str(c))

        conn, cur = sql_context(bypass=True)
        c = counts(cur)
        conn.rollback(); conn.close()
        check("bypass sees all seeded rows",
              c == {"partner_tenants": 2, "tenant_memberships": 2,
                    "access_audit_events": 2, "role_assignments": 1}, str(c))

        conn, cur = sql_context(tenant_id=tenant_a_id, subject="partner-token")
        cur.execute("SELECT id FROM partner_tenants ORDER BY id")
        tenants = [r[0] for r in cur.fetchall()]
        cur.execute("SELECT DISTINCT tenant_id FROM tenant_memberships")
        member_tenants = [r[0] for r in cur.fetchall()]
        cur.execute("SELECT DISTINCT tenant_id FROM access_audit_events")
        audit_tenants = [r[0] for r in cur.fetchall()]
        cur.execute("SELECT count(*) FROM role_assignments")
        role_count = cur.fetchone()[0]
        conn.rollback(); conn.close()
        check("tenant-A context sees only tenant A",
              tenants == [tenant_a_id] and member_tenants == [tenant_a_id]
              and audit_tenants == [tenant_a_id] and role_count == 0,
              f"tenants={tenants} members={member_tenants} audits={audit_tenants} roles={role_count}")

        conn, cur = sql_context(subject="partner-token")
        cur.execute("SELECT id FROM partner_tenants ORDER BY id")
        tenants = [r[0] for r in cur.fetchall()]
        cur.execute("SELECT subject, tenant_id FROM tenant_memberships")
        memberships = cur.fetchall()
        conn.rollback(); conn.close()
        check("subject-only context sees own memberships/tenant",
              tenants == [tenant_a_id] and memberships == [("partner-token", tenant_a_id)],
              f"tenants={tenants} memberships={memberships}")

        conn, cur = sql_context(tenant_id=tenant_a_id, subject="partner-token")
        violated = False
        try:
            # Raw SQL must use the enum member NAME ('TENANT_VIEWER'): the
            # SQLAlchemy Enum column stores names in the partnerrole PG enum
            # type, not the lowercase Python values.
            cur.execute(
                "INSERT INTO tenant_memberships (tenant_id, subject, partner_role, is_active) "
                "VALUES (%s, 'mallory', 'TENANT_VIEWER', true)", (tenant_b_id,))
            conn.commit()
        except Exception as exc:  # expected: RLS WITH CHECK violation
            # Prove it was the policy that blocked us, not e.g. a type error.
            violated = "row-level security" in str(exc)
            print(f"  cross-tenant insert blocked: {type(exc).__name__}: {exc}")
            conn.rollback()
        conn.close()
        check("cross-tenant INSERT blocked by WITH CHECK", violated)

        # App-level: partner endpoints through _rls_context on real PostgreSQL.
        from fastapi.testclient import TestClient

        from app.main import app

        headers = {"Authorization": f"Bearer {PARTNER_TOKEN}"}
        with TestClient(app) as client:
            mine = client.get("/api/partner/me/tenants", headers=headers)
            check("partner /me/tenants lists only tenant A",
                  mine.status_code == 200
                  and [t["tenant_id"] for t in mine.json()] == [tenant_a_id],
                  f"status={mine.status_code} body={mine.text[:200]}")
            summary_a = client.get(f"/api/partner/tenants/{tenant_a_id}/summary", headers=headers)
            check("partner summary A = 200 tenant_owner",
                  summary_a.status_code == 200 and summary_a.json().get("your_role") == "tenant_owner",
                  f"status={summary_a.status_code}")
            summary_b = client.get(f"/api/partner/tenants/{tenant_b_id}/summary", headers=headers)
            check("partner summary B = 404 (no leak)", summary_b.status_code == 404,
                  f"status={summary_b.status_code}")
            internal = client.get("/api/users", headers=headers)
            check("partner token rejected on internal route", internal.status_code == 403,
                  f"status={internal.status_code}")

        admin.close()
    except Exception:
        traceback.print_exc()
        results.append(("verification completed without exception", False, "exception"))
    finally:
        if srv is not None:
            try:
                srv.cleanup()
            except Exception as exc:
                print(f"cleanup warning: {exc}")
        if pgdata is not None:
            shutil.rmtree(pgdata, ignore_errors=True)

    failed = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(failed)}/{len(results)} checks passed")
    if failed:
        print("FAILED:", [f[0] for f in failed])
        sys.exit(1)
    print("RLS LIVE VERIFICATION: ALL PASS")


if __name__ == "__main__":
    main()
