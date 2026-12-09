$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$BackendRoot = Join-Path $ProjectRoot "backend"
$FrontendRoot = Join-Path $ProjectRoot "frontend"
$PythonExe = Join-Path $BackendRoot ".venv\Scripts\python.exe"
$LogRoot = Join-Path $ProjectRoot ".dev-logs"

# The local launcher is intentionally development-only. Production must keep
# AUTH_ENABLED=true and provide managed bearer tokens.
$env:AUTH_ENABLED = "false"

function Test-PortListening([int] $Port) {
    return [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

if (-not (Test-Path $PythonExe)) {
    throw "Backend virtual environment not found at $PythonExe. Create it with: cd backend; python -m venv .venv; .\.venv\Scripts\pip.exe install -r requirements.txt"
}

if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    throw "npm was not found on PATH. Install Node.js or add its installation directory to PATH."
}

New-Item -ItemType Directory -Force -Path $LogRoot | Out-Null

if (Test-PortListening 8000) {
    Write-Host "Backend already running: http://localhost:8000" -ForegroundColor Yellow
} else {
    Start-Process -WindowStyle Hidden `
        -FilePath $PythonExe `
        -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000" `
        -WorkingDirectory $BackendRoot `
        -RedirectStandardOutput (Join-Path $LogRoot "backend.out.log") `
        -RedirectStandardError (Join-Path $LogRoot "backend.err.log") | Out-Null
    Write-Host "Starting backend..." -ForegroundColor Cyan
}

if (Test-PortListening 5173) {
    Write-Host "Frontend already running: http://localhost:5173" -ForegroundColor Yellow
} else {
    Start-Process -WindowStyle Hidden `
        -FilePath "npm.cmd" `
        -ArgumentList "run", "dev", "--", "--host", "0.0.0.0" `
        -WorkingDirectory $FrontendRoot `
        -RedirectStandardOutput (Join-Path $LogRoot "frontend.out.log") `
        -RedirectStandardError (Join-Path $LogRoot "frontend.err.log") | Out-Null
    Write-Host "Starting frontend..." -ForegroundColor Cyan
}

Start-Sleep -Seconds 2
Write-Host ""
Write-Host "LLM Governance Console" -ForegroundColor Green
Write-Host "  Web UI:   http://localhost:5173"
Write-Host "  API:      http://localhost:8000"
Write-Host "  API docs: http://localhost:8000/docs"
Write-Host "  Logs:     $LogRoot"

if (-not (Test-PortListening 8000) -or -not (Test-PortListening 5173)) {
    Write-Warning "One or more services did not start. Check the files in $LogRoot."
    exit 1
}
