import asyncio
from functools import partial
from fastapi import APIRouter, HTTPException

from ..model_manager import model_manager
from ..config import settings

router = APIRouter(prefix="/api/system", tags=["system"])


@router.get("/memory")
async def get_memory():
    """Return current memory usage and model states."""
    return model_manager.get_memory_info()


@router.get("/processes")
async def get_top_processes():
    """Return top memory-consuming processes on the system."""
    return {"processes": model_manager.get_top_processes(limit=15)}


@router.post("/models/custom-voice/load")
async def load_custom_voice():
    """Load the CustomVoice model."""
    if model_manager.custom_voice_state in ("loading", "unloading"):
        raise HTTPException(status_code=409, detail="模型正在切换状态 / Model is currently transitioning")
    if model_manager.custom_voice_model is not None:
        raise HTTPException(status_code=409, detail="模型已加载 / Model is already loaded")

    async with model_manager._state_lock:
        try:
            loop = asyncio.get_event_loop()
            await loop.run_in_executor(
                None,
                partial(model_manager.load_custom_voice, settings.custom_voice_model),
            )
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"加载失败: {e}")

    return {"status": "loaded", **model_manager.get_memory_info()}


@router.post("/models/custom-voice/unload")
async def unload_custom_voice():
    """Unload the CustomVoice model to free memory."""
    if model_manager.custom_voice_state in ("loading", "unloading"):
        raise HTTPException(status_code=409, detail="模型正在切换状态 / Model is currently transitioning")
    if model_manager.custom_voice_model is None:
        raise HTTPException(status_code=409, detail="模型未加载 / Model is already unloaded")

    async with model_manager._state_lock:
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(None, model_manager.unload_custom_voice)

    return {"status": "unloaded", **model_manager.get_memory_info()}


@router.post("/models/voice-design/load")
async def load_voice_design():
    """Load the VoiceDesign model."""
    if model_manager.voice_design_state in ("loading", "unloading"):
        raise HTTPException(status_code=409, detail="模型正在切换状态 / Model is currently transitioning")
    if model_manager.voice_design_model is not None:
        raise HTTPException(status_code=409, detail="模型已加载 / Model is already loaded")

    async with model_manager._state_lock:
        try:
            loop = asyncio.get_event_loop()
            await loop.run_in_executor(
                None,
                partial(model_manager.load_voice_design, settings.voice_design_model),
            )
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"加载失败: {e}")

    return {"status": "loaded", **model_manager.get_memory_info()}


@router.post("/models/voice-design/unload")
async def unload_voice_design():
    """Unload the VoiceDesign model to free memory."""
    if model_manager.voice_design_state in ("loading", "unloading"):
        raise HTTPException(status_code=409, detail="模型正在切换状态 / Model is currently transitioning")
    if model_manager.voice_design_model is None:
        raise HTTPException(status_code=409, detail="模型未加载 / Model is already unloaded")

    async with model_manager._state_lock:
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(None, model_manager.unload_voice_design)

    return {"status": "unloaded", **model_manager.get_memory_info()}
