from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.auth import router as auth_router
from app.api.platform import router as platform_router
from app.api.portal import router as portal_router
from app.api.routes import router
from app.api.webhooks import router as webhooks_router
from app.core.config import settings

app = FastAPI(
    title="MortgagePine API",
    version="0.1.0",
    description="Core backend: CRM data, qualification engine, ML/data pipelines.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(router)
app.include_router(webhooks_router)
app.include_router(portal_router)
app.include_router(platform_router)


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "env": settings.app_env}
