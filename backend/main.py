from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .model_manager import model_manager
from .routers import tts, chat, system


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load models on startup, cleanup on shutdown."""
    # Startup: load models
    print("=" * 60)
    print("  Qwen3-TTS Server Starting...")
    print("=" * 60)

    # Load CustomVoice model (primary)
    try:
        model_manager.load_custom_voice(settings.custom_voice_model)
    except Exception as e:
        model_manager.custom_voice_state = "unloaded"
        print(f"[ERROR] Failed to load CustomVoice model: {e}")
        print("[WARN] TTS generation will not be available.")

    # Load VoiceDesign model (secondary)
    try:
        model_manager.load_voice_design(settings.voice_design_model)
    except Exception as e:
        model_manager.voice_design_state = "unloaded"
        print(f"[WARN] VoiceDesign model not loaded: {e}")
        print("[INFO] Voice Design feature will be disabled.")

    print("=" * 60)
    print("  Server ready! Visit http://localhost:8000/docs for API docs")
    print("=" * 60)

    yield

    # Shutdown: cleanup and free memory
    print("Shutting down Qwen3-TTS Server...")
    model_manager.unload_custom_voice()
    model_manager.unload_voice_design()
    print("Shutdown complete.")


app = FastAPI(
    title="Qwen3-TTS Server",
    description="本地 TTS 服务器 / Local TTS server powered by Qwen3-TTS on Apple M4 Max",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routers
app.include_router(tts.router)
app.include_router(chat.router)
app.include_router(system.router)


@app.get("/api/health")
async def health_check():
    """Health check endpoint with memory info."""
    memory = model_manager.get_memory_info()
    return {
        "status": "ok",
        "custom_voice_loaded": model_manager.custom_voice_model is not None,
        "voice_design_loaded": model_manager.voice_design_model is not None,
        "backend": "mlx",
        **memory,
    }
