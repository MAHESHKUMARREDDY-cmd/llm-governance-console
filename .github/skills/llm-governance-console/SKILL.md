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
