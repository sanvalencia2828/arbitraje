from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .database import engine, Base
from .routers import arbitrage, montecarlo, pools, alerts, triangular_arbitrage, market, backtest, allocation, strategy, sentiment, health, chain_selector_router, lending, rates, savings_plan

# Initialize FastAPI app first
app = FastAPI(
    title="EURC/USDC Arbitrage & USD/BRL/COP FX Monte Carlo Engine",
    description="Backend service for tracking blockchain stablecoin arbitrage and optimizing foreign currency transfers via statistical simulation."
)

# CORS middleware for communication with Vite React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # For development, we allow all origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Create database tables automatically on startup
Base.metadata.create_all(bind=engine)

from .services.scheduler import start_scheduler, stop_scheduler

@app.on_event("startup")
def startup_event():
    start_scheduler()

@app.on_event("shutdown")
def shutdown_event():
    stop_scheduler()

# Include API routers
app.include_router(health.router, prefix="/api")
app.include_router(arbitrage.router, prefix="/api")
app.include_router(montecarlo.router, prefix="/api")
app.include_router(pools.router, prefix="/api")
app.include_router(alerts.router, prefix="/api")
app.include_router(triangular_arbitrage.router, prefix="/api")
app.include_router(market.router, prefix="/api")
app.include_router(backtest.router, prefix="/api")
app.include_router(allocation.router, prefix="/api")
app.include_router(strategy.router, prefix="/api")
app.include_router(sentiment.router, prefix="/api")
app.include_router(chain_selector_router.router, prefix="/api")
app.include_router(lending.router, prefix="/api")
app.include_router(rates.router, prefix="/api")
app.include_router(savings_plan.router, prefix="/api")

@app.get("/")
def read_root():
    return {
        "status": "online",
        "message": "Welcome to the EURC/USDC Arbitrage & FX Monte Carlo Engine API!",
        "version": "1.0.0",
        "docs": "/docs",
        "health": "/api/health"
    }
