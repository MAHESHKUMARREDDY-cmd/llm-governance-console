# Agent Instructions for LLM Governance Console

## Project Overview
Local-first portfolio application for managing offline Ollama deployments and paid LLM subscriptions.

## Technology Stack
- **Backend**: FastAPI (Python 3.11+), SQLAlchemy, Pydantic, pytest
- **Frontend**: React 18, Vite, Vitest, Recharts
- **Database**: PostgreSQL (Docker)
- **Infrastructure**: Docker Compose, GitHub Actions CI

## Build & Test Commands

### Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m pytest tests -v
python -m uvicorn app.main:app --reload
```

### Frontend
```powershell
cd frontend
npm install
npm run dev
npm run build
npm run test -- --run
```

### Docker
```powershell
docker compose config
docker compose up -d
```

### Full CI (GitHub Actions)
```powershell
# Runs on push/PR via .github/workflows/ci.yml
pytest backend/tests -v
npm --prefix frontend ci
npm --prefix frontend run build
```

## Critical Error Patterns to Avoid

1. **Pydantic v2 Config Deprecation**: Use `ConfigDict` instead of class-based `config` in models
   - See warnings in `backend/app/main.py` lines 400-726
   - Fix: Replace `class Config:` with `model_config = ConfigDict(from_attributes=True)`

2. **datetime.utcnow() Deprecation**: Use timezone-aware `datetime.now(timezone.utc)`
   - Found in `backend/app/main.py` lines 1366, 1549, 1555, 1592, 1598, 1618
   - Fix: Import `timezone` from `datetime` and use `datetime.now(timezone.utc)`

3. **asyncio.iscoroutinefunction Deprecation**: Use `inspect.iscoroutinefunction()`
   - Multiple warnings from pytest-asyncio and FastAPI routing

4. **Node.js PATH Issues**: On Windows, ensure `C:\Program Files\nodejs` is in PATH for npm/npx

## External Integrations

### freee MCP Server (Separate Project - Requires freee Account)
Location: `C:\Users\mchen\freee-mcp`
- **Setup**: Method B (Clone & Build) + PM2 + System Env Vars + Claude Desktop Config
- **Runtime**: Bun 1.4.5 + Node.js 26.14.0
- **Process Manager**: PM2 (auto-start on boot)
- **Credentials**: Stored as system environment variables (`FREEE_CLIENT_ID`, `FREEE_CLIENT_SECRET`)
- **Client Config**: `%APPDATA%\Claude\claude_desktop_config.json`

#### freee-mcp Commands
```powershell
# Build
cd C:\Users\mchen\freee-mcp
cmd /c "set PATH=C:\Program Files\nodejs;%APPDATA%\npm;%PATH% && bun run build"

# PM2 Management
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup windows  # Run as Admin
pm2 logs freee-mcp
pm2 restart freee-mcp

# Manual Run
cmd /c "set PATH=C:\Program Files\nodejs;%APPDATA%\npm;%PATH% && bun run start"
```

### Local freee MCP Server (Mock - No Credentials Needed)
Location: `C:\Users\mchen\local-freee-mcp`
- **Setup**: TypeScript + Node.js + PM2 (no external API calls)
- **Runtime**: Node.js 26.14.0 + TypeScript 5.6
- **Process Manager**: PM2 (auto-start via Task Scheduler)
- **Credentials**: None required (mock data)
- **Client Config**: `%APPDATA%\Claude\claude_desktop_config.json` (key: `local-freee`)

#### local-freee-mcp Commands
```powershell
# Build
cd C:\Users\mchen\local-freee-mcp
cmd /c "set PATH=C:\Program Files\nodejs;%APPDATA%\npm;%PATH% && npm run build"

# PM2 Management
npm run pm2:status   # pm2 list
npm run pm2:start    # pm2 start ecosystem.config.cjs
npm run pm2:logs     # pm2 logs local-freee-mcp
npm run pm2:restart  # pm2 restart local-freee-mcp
npm run pm2:stop     # pm2 stop local-freee-mcp

# Manual Run
npm run start
```

#### Available Tools (8)
- `list_companies` - 3 mock companies
- `get_company` - Company details by ID
- `list_account_items` - 8 account categories (現金, 普通預金, 売掛金, etc.)
- `list_partners` - 3 business partners
- `list_journals` - Filterable journal entries (date range, company)
- `get_journal` - Journal details by ID
- `create_journal` - Create new entry (in-memory)
- `get_trial_balance` - Calculated trial balance for period

## Git Workflow
- Branch: `main` (protected)
- Commit Convention: Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`)
- Pre-push: Run local tests and lint
- Never commit secrets (`.env`, API keys)

## Environment Variables
- Backend: `backend/.env` (see `.env.example`)
- Frontend: `frontend/.env` (Vite vars prefixed with `VITE_`)
- freee-mcp: System env vars `FREEE_CLIENT_ID`, `FREEE_CLIENT_SECRET`