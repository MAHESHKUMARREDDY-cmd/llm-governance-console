# Architecture

The MVP has three runtime parts:

- **React dashboard:** displays model, subscription, usage, and health summaries.
- **FastAPI service:** owns REST endpoints and SQLite data storage.
- **Ollama server:** provides local model inventory from `/api/tags`.

The browser communicates directly with FastAPI at `http://localhost:8000`. In Docker, the frontend and backend are separate containers and Ollama is reached through `host.docker.internal`.

Production deployment should replace SQLite with PostgreSQL, move secrets to a secret manager, add Entra ID authentication, and add centralized metrics and audit storage.

The target internal administrative hierarchy, partner console boundary,
permission matrices, login workflows, and incremental rollout are described in
[access-control-rbac.md](access-control-rbac.md).
