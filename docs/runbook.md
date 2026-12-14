# Operations Runbook

## Ollama Health Check

Call `GET http://localhost:8000/api/models`.

- `200`: Ollama is reachable and model inventory was returned.
- `503`: Ollama is unavailable.

## Model Deployment

1. Verify available disk and memory.
2. Review the model license and deployment requirements.
3. Pull the selected model during an approved maintenance window.
4. Run the application health check.
5. Record the model, version, owner, and server in the dashboard.

## Upgrade: database moved to /app/data

The backend image runs as uid 10001, and `docker-compose.yml` mounts the data
volume at `/app/data`. An older stack kept `llm_governance.db` at the root of
the `backend-data` volume, owned by root. The new container cannot write it.

Move the file once, as root, then start the stack:

```bash
docker run --rm -v llm-governance-console_backend-data:/v alpine \
  sh -c 'mkdir -p /v/data && mv /v/llm_governance.db /v/data/ 2>/dev/null; chown -R 10001:10001 /v'
```

A fresh stack needs no step: the volume is created with the right owner.

## Backup

For local SQLite deployment, back up `llm_governance.db` after stopping or quiescing the backend.

```powershell
Copy-Item llm_governance.db .\backups\llm_governance-<date>.db
```

## Incident Response

1. Mark the affected environment in the dashboard or incident record.
2. Check Ollama, disk, memory, API latency, and application logs.
3. Pause affected subscriptions or access if usage or security is abnormal.
4. Escalate to the vendor with timestamps and request identifiers.
5. Document root cause and preventive actions.
