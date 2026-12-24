from app.routes.analyze import router as analyze_router
from app.routes.assistant import router as assistant_router
from app.routes.categorize import router as categorize_router
from app.routes.duplicates import router as duplicates_router
from app.routes.health import router as health_router
from app.routes.prioritize import router as prioritize_router
from app.routes.summarize import router as summarize_router

__all__ = [
    "analyze_router",
    "assistant_router",
    "categorize_router",
    "duplicates_router",
    "health_router",
    "prioritize_router",
    "summarize_router",
]
