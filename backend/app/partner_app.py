"""Partner-only deployment entrypoint.

Run with:  uvicorn app.partner_app:app --host 0.0.0.0 --port 8000

This process shares the models, security module, and database with the
internal app, but prunes the router to ``/api/partner/*`` plus
``/api/health`` before serving. Internal routes do not exist here at all
(they return 404, not 403), so a partner token/audience can never reach
internal governance APIs from this deployment. Deploy it as a separate
service/origin with its own OIDC audience (``OIDC_PARTNER_AUDIENCE`` /
``PARTNER_AUTH_TOKEN``) and no internal tokens configured; see
docker-compose.yml profiles and docs/access-control-rbac.md.

Importing this module mutates the shared ``app.main.app`` router in the
current process. That is intended for the dedicated partner process; tests
that need both surfaces in one process import this module in a subprocess.
"""

from .main import _apply_app_surface, app

_apply_app_surface("partner")

__all__ = ["app"]
