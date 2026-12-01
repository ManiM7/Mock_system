import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core import database
from app.core.config import get_settings
from app.history.router import router as history_router
from app.mocks.router import router as mocks_router
from app.runtime.router import router as runtime_router
from app.seed import seed_demo_data

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    db = await database.connect()
    if settings.seed_demo_data:
        await seed_demo_data(db)
    yield
    await database.disconnect()


def create_app(lifespan_handler=lifespan) -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        description=(
            "Create mock APIs under `/api/mocks`, call them under `/mock/<path>`, "
            "and inspect or replay recorded requests under `/api/history`."
        ),
        version="1.0.0",
        lifespan=lifespan_handler,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Mock-Log-Id", "X-Mock-Id", "X-Mock-Scenario"],
    )
    app.include_router(mocks_router)
    app.include_router(history_router)
    app.include_router(runtime_router)

    @app.get("/health", tags=["health"])
    async def health():
        await database.get_db().command("ping")
        return {"status": "ok"}

    return app


app = create_app()
