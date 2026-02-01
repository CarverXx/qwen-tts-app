import io
import numpy as np
import soundfile as sf
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse

from ..schemas import TTSRequest, VoiceDesignRequest
from ..model_manager import model_manager
from ..utils import detect_language, sanitize_for_tts

router = APIRouter(prefix="/api/tts", tags=["tts"])


@router.get("/speakers")
async def get_speakers():
    """Return the list of available speakers."""
    speakers = model_manager.get_speakers()
    return {"speakers": speakers}


@router.get("/languages")
async def get_languages():
    """Return the list of supported languages."""
    languages = model_manager.get_languages()
    return {"languages": languages}


@router.post("/generate")
async def generate_speech(request: TTSRequest):
    """Generate speech from text using CustomVoice model with predefined speakers."""
    if model_manager.custom_voice_model is None:
        raise HTTPException(status_code=503, detail="CustomVoice model not loaded")

    try:
        # 清洗文本中的 markdown 等特殊字符，避免 TTS 乱码
        clean_text = sanitize_for_tts(request.text)

        # 始终显式传语言参数，不依赖模型的 Auto 检测（Auto 检测中文常失败导致乱码）
        language = request.language
        if not language or language == "Auto":
            language = detect_language(clean_text)

        kwargs = {
            "text": clean_text,
            "speaker": request.speaker,
            "language": language,
            # Explicit generation parameters for audio quality
            "max_tokens": 2048,
            "temperature": 0.8,
            "top_k": 50,
            "top_p": 0.95,
            "repetition_penalty": 1.05,
        }

        # Add instruct if provided (emotion/style control)
        if request.instruct:
            kwargs["instruct"] = request.instruct

        # MLX returns a Generator[GenerationResult] — collect results
        results = list(model_manager.custom_voice_model.generate_custom_voice(**kwargs))
        audio_np = np.array(results[0].audio)
        sr = results[0].sample_rate

        # Write WAV to in-memory buffer
        buffer = io.BytesIO()
        sf.write(buffer, audio_np, sr, format="WAV")
        buffer.seek(0)

        return StreamingResponse(
            buffer,
            media_type="audio/wav",
            headers={"Content-Disposition": "attachment; filename=output.wav"},
        )
    except Exception as e:
        print(f"[TTS Error] {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/voice-design")
async def generate_voice_design(request: VoiceDesignRequest):
    """Generate speech using VoiceDesign model with natural language voice descriptions."""
    if model_manager.voice_design_model is None:
        raise HTTPException(
            status_code=503,
            detail="VoiceDesign model not loaded. Only CustomVoice is available.",
        )

    try:
        clean_text = sanitize_for_tts(request.text)

        language = request.language
        if not language or language == "Auto":
            language = detect_language(clean_text)

        kwargs = {
            "text": clean_text,
            "instruct": request.instruct,
            "language": language,
            # Explicit generation parameters for audio quality
            "max_tokens": 2048,
            "temperature": 0.8,
            "top_k": 50,
            "top_p": 0.95,
            "repetition_penalty": 1.05,
        }

        # MLX returns a Generator[GenerationResult] — collect results
        results = list(model_manager.voice_design_model.generate_voice_design(**kwargs))
        audio_np = np.array(results[0].audio)
        sr = results[0].sample_rate

        buffer = io.BytesIO()
        sf.write(buffer, audio_np, sr, format="WAV")
        buffer.seek(0)

        return StreamingResponse(
            buffer,
            media_type="audio/wav",
            headers={"Content-Disposition": "attachment; filename=output.wav"},
        )
    except Exception as e:
        print(f"[VoiceDesign Error] {e}")
        raise HTTPException(status_code=500, detail=str(e))
