from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from ..database import get_db
from ..services.triangular import TriangularArbitrage
from ..models import TriangularOpportunity
from pydantic import BaseModel
from typing import List, Optional

router = APIRouter(prefix="/triangular", tags=["triangular"])

class ExecuteRequest(BaseModel):
    opportunity_id: Optional[int] = None
    route_key: str
    reference_amount: float = 1000.0

@router.get("/opportunities")
def get_opportunities(
    rpc_url: str = Query(None),
    pool_address: str = Query(None),
    amount: float = Query(1000.0),
    threshold: float = Query(0.3),
    dex: str = Query("all"),
    db: Session = Depends(get_db)
):
    """
    Returns active triangular arbitrage opportunities.
    """
    try:
        engine = TriangularArbitrage(db, rpc_url, pool_address)
        opps = engine.find_opportunities(amount, threshold, dex_filter=dex)
        
        # Save high-profit opportunities in background/DB for history logging
        for opp in opps:
            if opp["net_profit_percent"] >= threshold:
                engine.save_opportunity(opp)
                
        return opps
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Triangular search failed: {str(e)}")

@router.post("/execute")
def execute_opportunity(req: ExecuteRequest, db: Session = Depends(get_db)):
    """
    Simulates execution of a triangular arbitrage route.
    """
    try:
        # Search db if opportunity_id is provided
        opp = None
        if req.opportunity_id:
            opp = db.query(TriangularOpportunity).filter(TriangularOpportunity.id == req.opportunity_id).first()
            if opp:
                opp.executed = True
                db.commit()
                db.refresh(opp)
                
        # Simulate execution payload
        return {
            "status": "success",
            "message": f"Successfully simulated execution for route: {req.route_key}",
            "opportunity_id": opp.id if opp else None,
            "executed": True,
            "reference_amount_usd": req.reference_amount,
            "estimated_net_profit_usd": req.reference_amount * 0.005 # Mock execution profit (e.g. 0.5%)
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Simulated execution failed: {str(e)}")

@router.get("/history")
def get_arbitrage_history(db: Session = Depends(get_db)):
    """
    Returns the log of recently found opportunities from the database.
    """
    opps = db.query(TriangularOpportunity).order_by(TriangularOpportunity.timestamp.desc()).limit(30).all()
    # Format for JSON
    res = []
    for o in opps:
        res.append({
            "id": o.id,
            "timestamp": o.timestamp.strftime("%Y-%m-%d %H:%M:%S"),
            "route": o.route,
            "net_profit_percent": o.net_profit_percent,
            "profit_usd": o.profit_usd,
            "executed": o.executed,
            "details": o.details
        })
    return res
