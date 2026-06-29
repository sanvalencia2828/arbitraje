# 🚀 Plataforma Integral de Arbitraje Multi-Par y Gestión de Activos Fiat

**Sistema robusto de monitoreo de arbitraje on-chain + simulaciones Monte Carlo para operaciones FX**

> EURC/USDC • ETH/BTC • LINK/BTC • USD/BRL • USD/COP

---

## 📋 Tabla de Contenidos

1. [Características](#características)
2. [Requisitos](#requisitos)
3. [Instalación](#instalación)
4. [Iniciar la Aplicación](#iniciar-la-aplicación)
5. [Arquitectura](#arquitectura)
6. [Módulos](#módulos)
7. [APIs](#apis)
8. [Configuración](#configuración)

---

## ✨ Características

### 🔗 Módulo de Arbitraje On-Chain
- ✅ Monitoreo en tiempo real de pares EURC/USDC, ETH/BTC, LINK/BTC
- ✅ Obtención de precios con **fallback inteligente** (Chainlink → Binance → CoinGecko)
- ✅ **Circuit Breaker** para recuperación automática de servicios caídos
- ✅ **Caché inteligente** con TTL para optimizar llamadas a APIs externas
- ✅ Cálculo de ganancia neta realista (spread - gas - fees)
- ✅ Score de Riesgo transparente (0-100): liquidez, volatilidad, MEV

### 📊 Simulador Monte Carlo Avanzado
- ✅ Simulaciones para USD/BRL y USD/COP con 5000+ trayectorias
- ✅ Incluye comisiones bancarias y costos fijos configurables
- ✅ Test Jarque-Bera para validación de normalidad
- ✅ Recomendaciones en lenguaje natural
- ✅ Gráficos de trayectorias e histogramas

### 🔔 Sistema Inteligente de Alertas
- ✅ Alertas visuales (toast notifications)
- ✅ Alertas por email (SMTP - Gmail)
- ✅ Alertas por Telegram (bot + chat ID)
- ✅ Historial completo con filtros por fecha/tipo
- ✅ Configuración de umbrales personalizables

### 🛡️ Resiliencia de Producción
- ✅ **Circuit Breaker** para cada servicio externo
- ✅ **Reintentos con backoff exponencial** en fallos
- ✅ **Caché distribuida** con validación de antigüedad
- ✅ **SQLite WAL mode** para escrituras concurrentes
- ✅ **AsyncIO** + ThreadPoolExecutor para concurrencia

### 🎨 Interfaz Moderna
- ✅ Glassmorphism oscuro (diseño premium)
- ✅ Dashboard centralizado con semáforos de estado
- ✅ Visualización de oportunidades con score desglosable
- ✅ Componentes React responsivos

---

## 🔧 Requisitos

- **Python 3.10+**
- **Node.js 18+**
- **npm 9+**
- **Windows PowerShell 5.0+** (para script `run_dev.ps1`)

### Verificar Instalaciones

```powershell
python --version     # Debe ser 3.10 o superior
node --version       # Debe ser 18.x o superior
npm --version        # Debe ser 9.x o superior
```

---

## 📦 Instalación

### 1. Clonar o Descargar el Proyecto

```bash
cd c:\Users\santi\OneDrive\Desktop\proyectos\arbitrajepp
```

### 2. Ejecutar Script de Configuración Automática

#### En Windows PowerShell:

```powershell
.\run_dev.ps1
```

**El script automáticamente:**
- ✅ Verifica requisitos (Python, Node.js)
- ✅ Crea entorno virtual Python
- ✅ Instala dependencias de ambos lados
- ✅ Crea archivo `.env` si no existe
- ✅ Inicia Backend en puerto 8000
- ✅ Inicia Frontend en puerto 5173

#### O Instalación Manual:

```powershell
# 1. Crear entorno virtual
python -m venv venv
.\venv\Scripts\Activate.ps1

# 2. Instalar dependencias Python
cd backend
pip install -r requirements.txt
cd ..

# 3. Instalar dependencias Node
cd frontend
npm install
cd ..

# 4. Copiar configuración
Copy-Item .env.example .env
```

---

## 🚀 Iniciar la Aplicación

### Opción 1: Script Automático (Recomendado)

```powershell
.\run_dev.ps1
```

### Opción 2: Ventanas Separadas

**Terminal 1 - Backend:**
```powershell
.\venv\Scripts\Activate.ps1
cd backend
python -m uvicorn app.main:app --reload --port 8000
```

**Terminal 2 - Frontend:**
```powershell
cd frontend
npm run dev
```

### Verificación

Una vez iniciado, acceder a:

| Servicio | URL | Descripción |
|----------|-----|-------------|
| **Frontend** | http://localhost:5173 | Aplicación React |
| **Backend API** | http://localhost:8000 | API FastAPI |
| **API Docs** | http://localhost:8000/docs | Swagger UI interactiva |
| **Health Check** | http://localhost:8000/api/health | Estado del sistema |
| **Circuit Breakers** | http://localhost:8000/api/health/circuit-breakers | Estado de resiliencia |

---

## 🏗️ Arquitectura

```
arbitrajepp/
├── backend/
│   └── app/
│       ├── main.py                 # FastAPI app principal
│       ├── config.py               # Configuración (pares, feeds)
│       ├── database.py             # SQLite + WAL mode
│       ├── models.py               # Modelos SQLAlchemy
│       ├── routers/
│       │   ├── health.py           # ← NUEVO: Estado de servicios
│       │   ├── arbitrage.py        # Oportunidades on-chain
│       │   ├── montecarlo.py       # Simulaciones FX
│       │   ├── alerts.py           # Sistema de alertas
│       │   └── ...
│       └── services/
│           ├── resilience.py       # ← NUEVO: Circuit Breaker + Caché
│           ├── data_fetchers.py    # ← NUEVO: Fallbacks inteligentes
│           ├── scheduler.py        # APScheduler background jobs
│           ├── uniswap.py          # Pool data
│           ├── chainlink.py        # Price feeds
│           └── ...
│
├── frontend/
│   └── src/
│       ├── components/
│       │   ├── Dashboard.jsx
│       │   ├── ArbitragePanel.jsx
│       │   ├── MonteCarloSimulator.jsx
│       │   ├── AlertConfig.jsx
│       │   ├── ServiceStatus.jsx   # ← NUEVO: Monitor de servicios
│       │   └── ...
│       ├── services/
│       │   └── api.js              # Cliente HTTP
│       └── App.jsx
│
├── .env                            # Variables de entorno (local)
├── .env.example                    # Template de .env
├── run_dev.ps1                     # Script de inicio (Windows)
└── README.md                       # Este archivo
```

---

## 📡 Módulos Principales

### Módulo 0: Arquitectura Asíncrona
**Archivo:** `backend/app/services/resilience.py`

Proporciona:
- **CircuitBreaker**: Detección automática de servicios caídos
- **CachedCallable**: Caché con TTL y validación
- **RetryConfig**: Reintentos con backoff exponencial

```python
# Ejemplo de uso
from services.resilience import get_circuit_breaker

breaker = get_circuit_breaker("chainlink", failure_threshold=5)
price = breaker.call(fetch_chainlink_price, symbol="ETH/USD")
```

### Módulo 1: Obtención de Datos Resiliente
**Archivo:** `backend/app/services/data_fetchers.py`

Fallback chain automático:
1. Chainlink (on-chain, más confiable)
2. Binance API (exchange, muy confiable)
3. CoinGecko API (free, respaldo)

```python
# Ejemplo
result = get_price_with_fallback("BTCUSDT")
# Retorna: {
#   "price": 45000.50,
#   "source": "binance",
#   "age_seconds": 0,
#   "warning": None
# }
```

### Módulo 2: Motor de Arbitraje
**Archivo:** `backend/app/services/scheduler.py`

Cada 45 segundos:
- Obtiene precio de pool Uniswap v3
- Compara con referencias Chainlink
- Calcula spread y ganancia neta
- Evalúa score de riesgo
- Dispara alertas si procede

### Módulo 3: Simulador Monte Carlo
**Archivo:** `backend/app/routers/montecarlo.py`

Para pares FX (USD/BRL, USD/COP):
- 5000 simulaciones de trayectoria
- Incluye costos bancarios
- Test Jarque-Bera de normalidad
- Recomendación en lenguaje natural

### Módulo 4: Sistema de Alertas
**Archivo:** `backend/app/routers/alerts.py`

Canales:
- 📱 Visual (toast en frontend)
- 📧 Email (SMTP - Gmail)
- 📱 Telegram (bot)

### Módulo 5: Interfaz React
**Archivo:** `frontend/src/components/`

Componentes principales:
- `Dashboard.jsx`: Estado general + top oportunidades
- `ArbitragePanel.jsx`: Lista de pares activos
- `MonteCarloSimulator.jsx`: Formulario + resultados
- `AlertConfig.jsx`: Configuración de alertas
- `ServiceStatus.jsx`: Monitor de servicios externos

---

## 🔌 APIs Principales

### Health & Status

```bash
# Health check básico
GET /api/health
# Response: { "status": "online", "version": "1.0.0" }

# Estado de Circuit Breakers
GET /api/health/circuit-breakers
# Response: { "circuit_breakers": { "chainlink": { "state": "closed" }, ... } }

# Estado de cachés
GET /api/health/caches
# Response: { "caches": { "binance": { "valid_entries": 5, ... }, ... } }

# Diagnóstico completo
GET /api/health/full-diagnostics
```

### Arbitrage

```bash
# Obtener oportunidades activas
GET /api/arbitrage/opportunities

# Historial de oportunidades
GET /api/arbitrage/history?days=7

# Score desglosado
GET /api/arbitrage/opportunities/{id}/risk-breakdown
```

### Monte Carlo

```bash
# Ejecutar simulación
POST /api/montecarlo/simulate
{
  "symbol": "USD/BRL",
  "amount_usd": 1000,
  "commission_percent": 1.5,
  "fixed_cost_usd": 10,
  "horizon_days": 30
}

# Historial
GET /api/montecarlo/history
```

### Alerts

```bash
# Configurar alerta
POST /api/alerts/configure
{
  "type": "spread",
  "target": "EURC/USDC",
  "threshold": 0.005,
  "email": "usuario@gmail.com"
}

# Historial de alertas
GET /api/alerts/history?type=spread&days=7
```

---

## ⚙️ Configuración

### Variables de Entorno (`.env`)

```ini
# RPC URLs - Blockchain node access
ETHEREUM_RPC_PRIMARY=https://cloudflare-eth.com
ARBITRUM_RPC_PRIMARY=https://arb1.arbitrum.io/rpc

# External APIs
BINANCE_API_KEY=your_key           # Opcional
COINGECKO_API_KEY=your_key         # Opcional

# Email Alerts
SMTP_SERVER=smtp.gmail.com
SMTP_PORT=587
SMTP_USERNAME=your-email@gmail.com
SMTP_PASSWORD=your_app_password    # App-specific password, no contraseña normal

# Telegram Alerts
TELEGRAM_BOT_TOKEN=your_bot_token
TELEGRAM_CHAT_ID=your_chat_id

# Scheduler
ARBITRAGE_CHECK_INTERVAL=120       # segundos
MONTECARLO_RECALC_INTERVAL=21600   # 6 horas

# Circuit Breaker
CIRCUIT_BREAKER_FAILURE_THRESHOLD=5
CIRCUIT_BREAKER_RECOVERY_TIMEOUT=60

# Cache
POOL_TICK_CACHE_TTL=600            # 10 minutos
PRICE_CACHE_TTL=60                 # 1 minuto
```

### Configurar Gmail para Alertas por Email

1. **Habilitar autenticación de dos factores** en Google Account
2. **Generar contraseña de aplicación:**
   - Ir a https://myaccount.google.com/apppasswords
   - Seleccionar "Mail" y "Windows Computer"
   - Copiar contraseña generada
3. **Configurar en `.env`:**
   ```ini
   SMTP_USERNAME=tu-email@gmail.com
   SMTP_PASSWORD=xxxx-xxxx-xxxx-xxxx  # La contraseña generada
   ```

### Configurar Telegram para Alertas

1. **Crear bot:**
   - Hablar a @BotFather en Telegram
   - Comando: `/newbot`
   - Seguir instrucciones → obtener BOT_TOKEN

2. **Obtener Chat ID:**
   - Enviar mensaje a tu bot
   - Visitar: `https://api.telegram.org/bot{BOT_TOKEN}/getUpdates`
   - Copiar `chat.id` del JSON

3. **Configurar en `.env`:**
   ```ini
   TELEGRAM_BOT_TOKEN=123456:ABCdefGHIjklmnoPQRstuvWXYZ
   TELEGRAM_CHAT_ID=987654321
   ```

---

## 🧪 Pruebas

### Test Health Endpoints

```bash
# Desde PowerShell
$healthCheck = Invoke-WebRequest -Uri "http://localhost:8000/api/health" -UseBasicParsing
$healthCheck.Content | ConvertFrom-Json | Format-List

# O con curl (si está instalado)
curl http://localhost:8000/api/health
```

### Probar Fallback de Precios

```bash
# Test Binance fallback
curl http://localhost:8000/api/health/test-price-fetch?symbol=BTCUSDT

# Test Yahoo Finance
curl http://localhost:8000/api/health/test-fx-fetch?symbol=USDBRL=X
```

---

## 🐛 Troubleshooting

### Error: "Port 8000 already in use"

```powershell
# Encontrar proceso en puerto 8000
netstat -ano | findstr :8000

# Matar proceso (reemplaza PID)
taskkill /PID <PID> /F
```

### Error: "No module named 'fastapi'"

```powershell
# Verificar que venv está activado
.\venv\Scripts\Activate.ps1

# Reinstalar deps
pip install -r backend/requirements.txt
```

### Error: "Cannot connect to localhost:8000"

```powershell
# Verificar que backend está corriendo
Get-Process python | Where-Object {$_.ProcessName -eq "python"}

# O reiniciar backend
cd backend
python -m uvicorn app.main:app --reload --port 8000
```

### Frontend no carga en localhost:5173

```powershell
# Verificar que frontend está corriendo
cd frontend
npm run dev

# Si hay conflicto de puerto
npm run dev -- --port 5174
```

---

## 📚 Documentación Adicional

- **API Docs Interactiva:** http://localhost:8000/docs
- **Swagger UI:** http://localhost:8000/redoc
- **Código del Backend:** `backend/app/`
- **Código del Frontend:** `frontend/src/`

---

## 💡 Ejemplos de Uso

### Ejemplo 1: Monitorear Oportunidades de Arbitraje

```javascript
// frontend/src/services/api.js
const getOpportunities = async () => {
  const response = await fetch('http://localhost:8000/api/arbitrage/opportunities');
  return response.json();
};

// En un componente React
const [opportunities, setOpportunities] = useState([]);
useEffect(() => {
  getOpportunities().then(data => setOpportunities(data));
}, []);
```

### Ejemplo 2: Simular Operación FX

```bash
curl -X POST http://localhost:8000/api/montecarlo/simulate \
  -H "Content-Type: application/json" \
  -d '{
    "symbol": "USD/BRL",
    "amount_usd": 10000,
    "commission_percent": 1.5,
    "fixed_cost_usd": 25,
    "horizon_days": 30
  }'
```

### Ejemplo 3: Configurar Alerta por Email

```bash
curl -X POST http://localhost:8000/api/alerts/configure \
  -H "Content-Type: application/json" \
  -d '{
    "type": "spread",
    "target": "EURC/USDC",
    "threshold": 0.005,
    "email": "tu-email@gmail.com"
  }'
```

---

## 📊 Metrics & Monitoring

El sistema expone métricas en tiempo real:

- **Circuit Breakers:** Estado CLOSED/OPEN/HALF_OPEN
- **Cache Stats:** Hit/miss rates por fuente de datos
- **Data Age:** Antigüedad de datos en segundos
- **Service Health:** Disponibilidad de RPCs, Chainlink, Yahoo Finance

Acceder a: `/api/health/full-diagnostics`

---

## 🚢 Deployment (Próximo Paso)

Para desplegar en producción:

1. **Backend:** Usar Gunicorn + Nginx
2. **Frontend:** Buildear con `npm run build` → servir con static server
3. **Database:** Migrar a PostgreSQL
4. **Monitoring:** Integrar con Sentry/DataDog

---

## 📞 Soporte

Para problemas:

1. Revisar logs en terminal
2. Visitar `/api/health/full-diagnostics`
3. Verificar circuit breakers: `/api/health/circuit-breakers`
4. Revisar estado de cachés: `/api/health/caches`

---

## 📄 Licencia

Este proyecto es propietario. Todos los derechos reservados.

---

**¡Sistema listo para usar en desarrollo! 🚀**

Última actualización: 2026-06-08
