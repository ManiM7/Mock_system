# Local development without building Docker images for the app:
#   - MongoDB runs in Docker (only the database container)
#   - backend (Node.js) runs with auto-restart on http://localhost:8000
#   - frontend runs with Vite hot reload on http://localhost:5173
#
# Usage (from the project root):  powershell -ExecutionPolicy Bypass -File scripts\dev.ps1

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host "Starting MongoDB container..." -ForegroundColor Cyan
docker compose up -d mongo
if (-not $?) { Write-Host "Could not start MongoDB. Is Docker Desktop running?" -ForegroundColor Red; exit 1 }

$backend = Join-Path $root "backend-service"
if (-not (Test-Path (Join-Path $backend "node_modules"))) {
    Write-Host "Installing backend dependencies..." -ForegroundColor Cyan
    Push-Location $backend; npm install; Pop-Location
}

$frontend = Join-Path $root "frontend-service"
if (-not (Test-Path (Join-Path $frontend "node_modules"))) {
    Write-Host "Installing frontend dependencies..." -ForegroundColor Cyan
    Push-Location $frontend; npm install; Pop-Location
}

Start-Process powershell -WorkingDirectory $backend -ArgumentList "-NoExit", "-Command", "npm run dev"
Start-Process powershell -WorkingDirectory $frontend -ArgumentList "-NoExit", "-Command", "npm run dev"

Write-Host ""
Write-Host "UI:        http://localhost:5173" -ForegroundColor Green
Write-Host "API docs:  http://localhost:8000/docs" -ForegroundColor Green
Write-Host "Mocks at:  http://localhost:5173/mock/<path>  (or http://localhost:8000/mock/<path>)" -ForegroundColor Green
