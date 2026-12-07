---
name: llm-governance-console
description: 'Build and operate the LLM governance console. Use for implementing FastAPI and React features, Ollama health checks, subscription tracking, access governance, Docker deployment, local tests, documentation, and GitHub updates.'
argument-hint: 'Feature, module, bug, test, deployment step, or GitHub task'
user-invocable: true
disable-model-invocation: false
---

# LLM Governance Console

## Project Goals

Build a local-first application that inventories offline Ollama deployments and tracks paid LLM subscriptions, usage, access, budgets, renewals, policies, training, backups, and audit records.

## Technology

- React frontend
- FastAPI backend
- PostgreSQL database
- Ollama integration
- Docker Compose
- pytest and Vitest or React Testing Library
- Git and GitHub Actions

## Workflow

1. Inspect the current repository, package files, tests, environment variables, and Docker configuration.
2. Implement the smallest complete vertical slice for the requested feature.
3. Keep API contracts in Pydantic models and database changes in migrations or a clear SQL schema.
4. Add focused backend and frontend tests.
5. Run local validation before each GitHub-ready change:
   - Backend syntax and tests
   - Frontend build and tests
   - Docker Compose configuration
   - Secret and sensitive-file scan
6. Update README and API documentation when behavior changes.
7. Report validation results and any remaining manual setup clearly.

## Local Validation

```powershell
python -m pytest tests -v
npm --prefix frontend run test -- --run
npm --prefix frontend run build
docker compose config
```

If Docker, Node.js, Python, or Ollama are unavailable, report the missing prerequisite and provide the exact installation command.

## Ollama Integration

- Connect only to the configured Ollama server URL.
- Discover models through `GET /api/tags`.
- Never expose Ollama credentials or API keys in source files.
- Store server URL and status in configuration or PostgreSQL.
- Record health-check timestamp and failure details.
- Do not pull, delete, or upgrade models automatically unless the user explicitly requests it.

## Subscription and Secrets Rules

- Store API keys and secret values only in environment variables or a secret manager.
- Never put secrets in database seed files, screenshots, logs, commits, or README examples.
- Use access approvals and audit events for sensitive operations.
- Reconcile tracked usage and entitlement totals without presenting unverified vendor data as factual.

## GitHub Updates

Before updating GitHub:

1. Inspect `git status` and do not overwrite unrelated changes.
2. Create a focused branch unless the user explicitly requests the current branch.
3. Review the diff for secrets and unintended files.
4. Commit with a concise imperative message.
5. Push using the configured remote.
6. Open or update a pull request only when a GitHub CLI session is authenticated and the user requested it.

Never create a commit or push unless the user explicitly asks for those actions.

## freee MCP Server Integration (External)

### Setup: Method B (Clone & Build) + PM2 + System Env Vars + Claude Desktop Config

**Location**: `C:\Users\mchen\freee-mcp` (separate repository)

### Prerequisites
- Node.js 20+ (`C:\Program Files\nodejs`)
- Bun 1.4.5+ (via `npm install -g bun`)
- PM2 (via `npm install -g pm2`)
- Git for Windows (`C:\Program Files\Git\bin`)

### Installation Steps
```powershell
# 1. Clone & Build
git clone https://github.com/freee/freee-mcp.git
cd freee-mcp
cmd /c "set PATH=C:\Program Files\nodejs;%APPDATA%\npm;%PATH% && bun run build"

# 2. Set System Environment Variables (User scope)
[Environment]::SetEnvironmentVariable("FREEE_CLIENT_ID", "your_client_id", "User")
[Environment]::SetEnvironmentVariable("FREEE_CLIENT_SECRET", "your_client_secret", "User")

# 3. Configure PM2 (ecosystem.config.cjs in project root)
module.exports = {
  apps: [{
    name: 'freee-mcp',
    script: 'bin/freee-mcp.js',
    cwd: 'C:\\Users\\mchen\\freee-mcp',
    env: {
      NODE_ENV: 'production',
      FREEE_CLIENT_ID: process.env.FREEE_CLIENT_ID,
      FREEE_CLIENT_SECRET: process.env.FREEE_CLIENT_SECRET
    },
    error_file: 'logs/err.log',
    out_file: 'logs/out.log',
    log_file: 'logs/combined.log',
    time: true,
    autorestart: true,
    max_memory_restart: '1G'
  }]
};

# 4. Start & Enable Auto-start
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup windows  # Run in Admin PowerShell
```

### Claude Desktop Configuration
**File**: `%APPDATA%\Claude\claude_desktop_config.json`
```json
{
  "mcpServers": {
    "freee": {
      "command": "node",
      "args": ["C:\\Users\\mchen\\freee-mcp\\bin\\freee-mcp.js"],
      "env": {
        "FREEE_CLIENT_ID": "your_client_id",
        "FREEE_CLIENT_SECRET": "your_client_secret"
      }
    }
  }
}
```

### Verification
```powershell
# Check PM2 status
pm2 list
pm2 logs freee-mcp

# Test in Claude Desktop: "List my freee companies"
```

### Key Commands Reference
| Task | Command |
|------|---------|
| Build | `cmd /c "set PATH=C:\Program Files\nodejs;%APPDATA%\npm;%PATH% && bun run build"` |
| Start | `pm2 start ecosystem.config.cjs` |
| Logs | `pm2 logs freee-mcp` |
| Restart | `pm2 restart freee-mcp` |
| Status | `pm2 list` |
| Update | `git pull && cmd /c "set PATH=... && bun run build" && pm2 restart freee-mcp` |

## Local freee MCP Server (Mock - No Credentials Required)

### Setup: TypeScript + Node.js + PM2 (Fully Offline)

**Location**: `C:\Users\mchen\local-freee-mcp` (separate repository)

### Prerequisites
- Node.js 20+ (`C:\Program Files\nodejs`)
- PM2 (via `npm install -g pm2`)
- Git for Windows (`C:\Program Files\Git\bin`)

### Installation Steps
```powershell
# 1. Clone & Build (already done)
git clone <local-repo-url> local-freee-mcp
cd local-freee-mcp
cmd /c "set PATH=C:\Program Files\nodejs;%APPDATA%\npm;%PATH% && npm run build"

# 2. Configure PM2 (ecosystem.config.cjs in project root)
module.exports = {
  apps: [{
    name: 'local-freee-mcp',
    script: 'dist/index.js',
    cwd: 'C:\\Users\\mchen\\local-freee-mcp',
    env: { NODE_ENV: 'production' },
    error_file: 'logs/err.log',
    out_file: 'logs/out.log',
    log_file: 'logs/combined.log',
    time: true,
    autorestart: true,
    max_memory_restart: '500M'
  }]
};

# 3. Start & Enable Auto-start
npm run pm2:start    # pm2 start ecosystem.config.cjs
npm run pm2:status   # pm2 list
# Auto-start: Run create-task.ps1 as Administrator, or add shortcut to shell:startup
```

### Claude Desktop Configuration
**File**: `%APPDATA%\Claude\claude_desktop_config.json`
```json
{
  "mcpServers": {
    "local-freee": {
      "command": "node",
      "args": ["C:\\Users\\mchen\\local-freee-mcp\\dist\\index.js"]
    }
  }
}
```

### Available Tools (8)
| Tool | Description |
|------|-------------|
| `list_companies` | 3 mock companies |
| `get_company` | Company details by ID |
| `list_account_items` | 8 account categories (現金, 普通預金, 売掛金, etc.) |
| `list_partners` | 3 business partners |
| `list_journals` | Filterable journal entries (date range, company) |
| `get_journal` | Journal details by ID |
| `create_journal` | Create new entry (in-memory) |
| `get_trial_balance` | Calculated trial balance for period |

### Verification
```powershell
# Check PM2 status
npm run pm2:status
npm run pm2:logs

# Test in Claude Desktop: "List my companies from local-freee"
```

### Key Commands Reference
| Task | Command |
|------|---------|
| Build | `cmd /c "set PATH=C:\Program Files\nodejs;%APPDATA%\npm;%PATH% && npm run build"` |
| Start | `npm run pm2:start` |
| Logs | `npm run pm2:logs` |
| Restart | `npm run pm2:restart` |
| Stop | `npm run pm2:stop` |
| Status | `npm run pm2:status` |
| Manual run | `npm run start` |
