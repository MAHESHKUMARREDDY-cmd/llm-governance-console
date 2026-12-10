# LLM Governance Console

A local-first portfolio application for managing offline Ollama deployments and paid LLM subscriptions.

## Demo and project brief

- **Netlify demo:** https://illustrious-fox-7e9270.netlify.app
- **Project idea and original prompt:** [docs/project-brief.md](docs/project-brief.md)
- **Deployment instructions:** [docs/deployment.md](docs/deployment.md)
- **Access control and RBAC design:** [docs/access-control-rbac.md](docs/access-control-rbac.md)
- **Document-to-feature preview:** Open `/feature-preview` in the console to preview Markdown/text and extract feature cards locally.

The Netlify demo is publicly available and runs in safe `VITE_DEMO_MODE`; it does not expose the local backend or infrastructure credentials.

## MVP Features

- Ollama model inventory and health checks
- Subscription and renewal tracking
- Budget and utilization summaries
- API-key metadata without storing secret values
- REST API documentation
- Hybrid LLM governance capstone foundation: inventory and data-classification routing

## Local Setup

### Start everything with one command (Windows PowerShell)

From the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-dev.ps1
```

The launcher starts FastAPI on `http://localhost:8000` and Vite on
`http://localhost:5173`. If either service is already running, it reuses the
existing process. Startup logs are written to `.dev-logs`.

### Prerequisites

- Python 3.11+
- Node.js 20+
- Ollama on Windows, optional for model discovery
- Docker Desktop, optional

### Backend

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
python -m uvicorn backend.app.main:app --reload
```

API documentation: http://localhost:8000/docs

### Capstone implementation

The staged enterprise implementation plan is documented in [docs/capstone-syllabus.md](docs/capstone-syllabus.md). The first stage provides a governed LLM inventory at `/api/inventory/assets` and fail-closed provider routing at `/api/governance/route`.

### Frontend

```powershell
npm --prefix frontend install
npm --prefix frontend run dev
```

Dashboard: http://localhost:5173

### Ollama

The console checks the configured Ollama endpoint at startup and exposes the live status at
`GET /api/system/capabilities`. By default it uses `http://localhost:11434`.

### Local-first capability checks

`GET /api/system/capabilities` verifies that telemetry is disabled by default, the database and
configured integrations are local, and Ollama is reachable. To monitor an MCP HTTP endpoint,
configure `MCP_SERVER_URL` before starting the backend. Set `LLM_TELEMETRY_ENABLED=true` only if
you intentionally want to mark telemetry as enabled; the application does not send analytics by
default.

```powershell
ollama serve
ollama pull qwen3:8b
```

Set `OLLAMA_URL=http://localhost:11434` to override the default server URL.

## Tests

```powershell
python -m pytest backend/tests -v
npm --prefix frontend run test -- --run
npm --prefix frontend run build
docker compose config
```

## GitHub

```powershell
git init
git add .
git commit -m "Initial LLM governance console"
git branch -M main
git remote add origin <your-github-repository-url>
git push -u origin main
```
