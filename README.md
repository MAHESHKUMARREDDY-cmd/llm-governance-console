# LLM Governance Console

A local-first portfolio application for managing offline Ollama deployments and paid LLM subscriptions.

## MVP Features

- Ollama model inventory and health checks
- Subscription and renewal tracking
- Budget and utilization summaries
- API-key metadata without storing secret values
- REST API documentation

## Local Setup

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

### Frontend

```powershell
npm --prefix frontend install
npm --prefix frontend run dev
```

Dashboard: http://localhost:5173

### Ollama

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
