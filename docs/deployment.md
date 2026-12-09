# Deployment protocol

## Local production-like API

1. Create a Python environment and install `backend/requirements.txt`.
2. Generate a Fernet key and set `LLM_SECRET_KEY`, `ADMIN_AUTH_TOKEN`, and `VIEWER_AUTH_TOKEN` in the service secret store.
3. Set `LIBVIRT_ENABLED=true` and `LIBVIRT_URI=qemu:///system` only on the host that owns `llm-gpu-node`.
4. Start the API from `backend` with `uvicorn app.main:app --host 127.0.0.1 --port 8000`.
5. Start the UI with `npm --prefix frontend run dev` or build it with `npm --prefix frontend run build`.

## GitHub Pages demo

The [deploy workflow](../.github/workflows/deploy.yml) builds the frontend with `VITE_DEMO_MODE=true`, so the public UI does not require access to the private Libvirt API.

```powershell
git status
git add backend frontend .github/workflows/deploy.yml docs scripts
git commit -m "feat: add secure libvirt orchestration and demo deployment"
git push origin main
```

## Netlify free demo deployment

Create a Netlify site from this GitHub repository. Netlify reads [netlify.toml](../netlify.toml), builds from `frontend`, publishes `dist`, enables `VITE_DEMO_MODE=true`, and applies the SPA fallback automatically. No backend, Ollama service, Libvirt host, or secret variables are required for the demo.

In Netlify, choose **Add new project → Import an existing project → GitHub**, select this repository, and deploy on the free plan. Do not add production credentials to the public demo site.

In repository settings, enable **Pages → GitHub Actions**. The workflow publishes `frontend/dist` after every push to `main`.
