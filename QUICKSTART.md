# 🚀 INICIO RÁPIDO - Sistema de Arbitraje Multi-Par

## Forma más rápida de comenzar (Windows)

```powershell
# 1. Abrir PowerShell en la carpeta del proyecto
cd c:\Users\santi\OneDrive\Desktop\proyectos\arbitrajepp

# 2. Ejecutar script de inicio
.\run_dev.ps1
```

**El script hará automáticamente:**
- ✅ Verificar Python y Node.js
- ✅ Crear entorno virtual
- ✅ Instalar todas las dependencias
- ✅ Crear configuración .env
- ✅ Iniciar Backend (puerto 8000)
- ✅ Iniciar Frontend (puerto 5173)

---

## Una vez iniciado

| Acceso | URL |
|--------|-----|
| 🌐 **Frontend** | http://127.0.0.1:5173 |
| 📡 **API Backend** | http://127.0.0.1:8000 |
| 📚 **API Docs** | http://127.0.0.1:8000/docs |
| ✅ **Health Check** | http://127.0.0.1:8000/api/health |

---

## Características Disponibles

### 💱 Arbitraje On-Chain
- Monitoreo EURC/USDC, ETH/BTC, LINK/BTC
- Precios con fallback automático (Chainlink → Binance → CoinGecko)
- Score de riesgo transparente
- Alertas en tiempo real

### 📊 Simulador FX Monte Carlo
- Simulaciones USD/BRL y USD/COP
- 5000+ trayectorias
- Recomendaciones en lenguaje natural
- Cálculo de costos bancarios

### 🔔 Sistema de Alertas
- 📱 Visual (toast)
- 📧 Email (Gmail SMTP)
- 📱 Telegram (bot)

### 🛡️ Resiliencia de Producción
- Circuit Breaker automático
- Reintentos con backoff
- Caché inteligente
- Escrituras concurrentes (SQLite WAL)

---

## 🔧 Configuración (Opcional)

Para habilitar notificaciones por email/Telegram, editar `.env`:

```ini
# Gmail SMTP
SMTP_USERNAME=tu-email@gmail.com
SMTP_PASSWORD=tu_app_password   # No la contraseña normal

# Telegram
TELEGRAM_BOT_TOKEN=tu_token
TELEGRAM_CHAT_ID=tu_chat_id
```

Ver `README.md` para instrucciones detalladas.

---

## 📖 Documentación Completa

```bash
cat README.md  # Ver documentación completa
```

---

## 🆘 Problemas Comunes

### Puerto 8000 ocupado
```powershell
netstat -ano | findstr :8000
taskkill /PID <PID> /F
```

### "No module named fastapi"
```powershell
.\venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
```

### Frontend no carga
```powershell
cd frontend
npm install
npm run dev
```

---

## 📞 Endpoints Principales

### 🏥 Health & Status
```bash
curl http://127.0.0.1:8000/api/health
curl http://127.0.0.1:8000/api/health/circuit-breakers
curl http://127.0.0.1:8000/api/health/caches
```

### 💱 Arbitrage
```bash
curl http://127.0.0.1:8000/api/arbitrage/opportunities
```

### 📊 Monte Carlo
```bash
curl -X POST http://127.0.0.1:8000/api/montecarlo/simulate \
  -H "Content-Type: application/json" \
  -d '{
    "symbol": "USD/BRL",
    "amount_usd": 1000,
    "commission_percent": 1.5,
    "fixed_cost_usd": 10,
    "horizon_days": 30
  }'
```

---

**¡Listo para usar! 🎉**
