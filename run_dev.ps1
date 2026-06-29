# Script para ejecutar Backend FastAPI + Frontend React en Windows
# Sistema de Arbitraje Multi-Par

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "PLATAFORMA DE ARBITRAJE MULTI-PAR v1.0" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# Verificar requisitos
Write-Host "`n[STEP 1] Verificando requisitos..." -ForegroundColor Yellow

$pythonCheck = python --version 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Python no encontrado. Instala Python 3.10+" -ForegroundColor Red
    exit 1
}
Write-Host "OK: Python $pythonCheck" -ForegroundColor Green

$nodeCheck = node --version 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Node.js no encontrado. Instala Node.js 18+" -ForegroundColor Red
    exit 1
}
Write-Host "OK: Node.js $nodeCheck" -ForegroundColor Green

# Crear entorno virtual
Write-Host "`n[STEP 2] Preparando entorno Python..." -ForegroundColor Yellow
if (-Not (Test-Path "venv")) {
    Write-Host "Creando entorno virtual..." -ForegroundColor Cyan
    python -m venv venv
    if ($LASTEXITCODE -eq 0) {
        Write-Host "OK: Entorno virtual creado" -ForegroundColor Green
    } else {
        Write-Host "ERROR: No se pudo crear venv" -ForegroundColor Red
        exit 1
    }
} else {
    Write-Host "OK: Entorno virtual existe" -ForegroundColor Green
}

# Activar venv
Write-Host "Activando entorno..." -ForegroundColor Cyan
& ".\venv\Scripts\Activate.ps1"

# Instalar deps Python
Write-Host "`n[STEP 3] Instalando dependencias Python..." -ForegroundColor Yellow
if (Test-Path "backend/requirements.txt") {
    pip install -q -r backend/requirements.txt 2>$null
    if ($LASTEXITCODE -eq 0) {
        Write-Host "OK: Dependencias Python instaladas" -ForegroundColor Green
    } else {
        Write-Host "ERROR: Fallo en instalacion de dependencias" -ForegroundColor Red
        exit 1
    }
}

# Instalar deps Node
Write-Host "`n[STEP 4] Instalando dependencias Node.js..." -ForegroundColor Yellow
if (Test-Path "frontend/package.json") {
    Set-Location frontend
    npm install --silent 2>$null
    Set-Location ..
    if ($LASTEXITCODE -eq 0) {
        Write-Host "OK: Dependencias Node instaladas" -ForegroundColor Green
    }
}

# Crear .env si no existe
Write-Host "`n[STEP 5] Configurando entorno..." -ForegroundColor Yellow
if (-Not (Test-Path ".env") -And (Test-Path ".env.example")) {
    Copy-Item ".env.example" ".env"
    Write-Host "OK: Archivo .env creado" -ForegroundColor Green
}

# Iniciar Backend
Write-Host "`n[STEP 6] Iniciando servicios..." -ForegroundColor Yellow
Write-Host "Backend en puerto 8000..." -ForegroundColor Cyan

$backendScript = {
    & ".\venv\Scripts\Activate.ps1"
    Set-Location backend
    Write-Host "`nBackend FastAPI iniciado en http://127.0.0.1:8000" -ForegroundColor Green
    Write-Host "Docs en http://127.0.0.1:8000/docs`n" -ForegroundColor Green
    uvicorn app.main:app --reload --port 8000 --host 127.0.0.1
}

Start-Process powershell -ArgumentList "-NoExit", "-Command", $backendScript

Start-Sleep -Seconds 3

# Iniciar Frontend
Write-Host "Frontend en puerto 5173..." -ForegroundColor Cyan
Set-Location frontend
Write-Host "`nFrontend React iniciado en http://127.0.0.1:5173`n" -ForegroundColor Green
npm run dev
