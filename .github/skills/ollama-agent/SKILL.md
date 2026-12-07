---
name: ollama-agent
description: Run and troubleshoot the local Ollama service for this governance console, including health checks and model discovery. Use for requests to start, inspect, or connect to Ollama; do not use for automatic model downloads, deletion, or upgrades.
metadata:
  short-description: Operate local Ollama safely
---

# Ollama Agent

Use this skill for local Ollama operations needed by the LLM governance console.

## Workflow

1. Check whether the `ollama` CLI is installed and inspect its version.
2. Use the configured server URL when one is available; otherwise use Ollama's local default (`http://localhost:11434`). Do not invent credentials or expose them in output.
3. Check service reachability with the Ollama version endpoint and discover installed models with `GET /api/tags` or `ollama list`.
4. If the user explicitly asks to run/start Ollama, start the service with the platform-appropriate command and verify it becomes reachable. Keep long-running processes in the background.
5. Report the exact status, endpoint, discovered models, and any actionable failure.

## Safety boundaries

- Do not pull, delete, upgrade, or otherwise change models unless the user explicitly requests that operation.
- Do not change firewall rules, system services, startup configuration, or repository secrets as part of a health check.
- Do not write credentials, API keys, or secret environment values to source files, logs, or reports.
- Prefer read-only diagnostics when the user asks to inspect or troubleshoot.

## This repository

- Keep Ollama integration pointed at the configured server URL.
- Record health-check timestamps and failure details in application code only when implementing a requested feature; a one-off check should just report results.
- For application changes, follow the repository's `llm-governance-console` skill and validate backend/frontend behavior as appropriate.
