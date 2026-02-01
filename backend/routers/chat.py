import io
import re
import base64
import numpy as np
import httpx
import soundfile as sf
from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse

from ..schemas import ChatRequest, ChatTTSRequest
from ..config import settings
from ..model_manager import model_manager
from ..utils import detect_language, sanitize_for_tts

router = APIRouter(prefix="/api/chat", tags=["chat"])

DEFAULT_SYSTEM_PROMPT = (
    "你是一个友好的AI助手。你的回复将被转换为语音，所以请用纯文本回复。"
    "不要使用任何markdown格式（如**粗体**、##标题、```代码块```、- 列表等），"
    "不要使用特殊符号、URL链接或表情符号。"
    "用自然口语化的方式回复，像说话一样表达，使用适当的段落长度。"
    "用用户使用的语言回复。\n\n"
    "You are a friendly AI assistant. Your responses will be converted to speech. "
    "Reply in plain text only. Never use markdown formatting, code blocks, bullet lists, "
    "URLs, or special characters. Speak naturally as if having a conversation, "
    "with appropriate paragraph length. "
    "Respond in the same language the user writes to you in."
)


def llm_chat(messages: list[dict]) -> str:
    """
    Send a chat completion request to any OpenAI-compatible API.
    Works with LM Studio, ZhipuAI, OpenAI, etc.
    """
    url = f"{settings.llm_base_url.rstrip('/')}/chat/completions"
    headers = {
        "Content-Type": "application/json",
    }
    if settings.llm_api_key:
        headers["Authorization"] = f"Bearer {settings.llm_api_key}"

    payload = {
        "model": settings.llm_model,
        "messages": messages,
        "max_tokens": settings.llm_max_tokens,
        "temperature": 0.7,
    }

    with httpx.Client(timeout=30000.0) as client:  # ~8.3 hours — effectively no timeout
        response = client.post(url, json=payload, headers=headers)
        response.raise_for_status()

    data = response.json()
    content = data["choices"][0]["message"]["content"]

    # Strip <think>...</think> reasoning blocks (common in abliterated/reasoning models)
    # Some models omit the opening <think> tag, so also handle </think> appearing alone
    content = re.sub(r'<think>[\s\S]*?</think>', '', content)
    # Handle case where opening <think> is missing but </think> is present
    if '</think>' in content:
        content = content.split('</think>')[-1]
    content = content.strip()

    return content


@router.post("/completions")
async def chat_completions(request: ChatRequest):
    """Send a message to LLM and get a text reply."""
    try:
        messages = []

        system_prompt = request.system_prompt or DEFAULT_SYSTEM_PROMPT
        messages.append({"role": "system", "content": system_prompt})

        if request.history:
            messages.extend(request.history)

        messages.append({"role": "user", "content": request.message})

        reply = llm_chat(messages)
        return {"reply": reply}
    except httpx.HTTPStatusError as e:
        error_msg = f"LLM API error: HTTP {e.response.status_code}"
        print(f"[Chat Error] {error_msg}")
        raise HTTPException(status_code=e.response.status_code, detail=error_msg)
    except httpx.ConnectError:
        error_msg = "无法连接到 LLM 服务，请确认 LM Studio 已启动 / Cannot connect to LLM service, please ensure LM Studio is running"
        print(f"[Chat Error] {error_msg}")
        raise HTTPException(status_code=503, detail=error_msg)
    except Exception as e:
        error_msg = str(e)
        print(f"[Chat Error] {error_msg}")
        raise HTTPException(status_code=500, detail=error_msg)


@router.post("/tts")
async def chat_then_speak(request: ChatTTSRequest):
    """Chat with LLM, then convert the reply to speech."""
    if model_manager.custom_voice_model is None:
        raise HTTPException(status_code=503, detail="CustomVoice model not loaded")

    try:
        # Step 1: Get chat reply from LLM
        messages = []

        system_prompt = request.system_prompt or DEFAULT_SYSTEM_PROMPT
        messages.append({"role": "system", "content": system_prompt})

        if request.history:
            messages.extend(request.history)

        messages.append({"role": "user", "content": request.message})

        reply = llm_chat(messages)

        # Step 2: Sanitize reply text for TTS (strip markdown, URLs, etc.)
        tts_text = sanitize_for_tts(reply)
        print(f"[ChatTTS] TTS text (sanitized, first 200 chars): {tts_text[:200]}")

        # Step 3: Detect language from sanitized text
        # 始终显式传语言参数，不依赖模型的 Auto 检测（Auto 检测中文常失败）
        language = request.language
        if not language or language == "Auto":
            language = detect_language(tts_text)

        # Step 4: Build TTS kwargs with speed control via instruct
        speed_instruct_map = {
            "slow": "语速较慢，缓慢朗读",
            "normal": "语速适中，自然流畅",
            "fast": "语速较快，快速朗读",
        }
        instruct = speed_instruct_map.get(request.speed, speed_instruct_map["normal"])

        # Guard: for very short text, force normal speed to avoid garbled audio
        if len(tts_text) < 15:
            instruct = speed_instruct_map["normal"]

        kwargs = {
            "text": tts_text,
            "speaker": request.speaker,
            "language": language,
            "instruct": instruct,
            # Explicit generation parameters for audio quality
            "max_tokens": 2048,
            "temperature": 0.8,
            "top_k": 50,
            "top_p": 0.95,
            "repetition_penalty": 1.05,
        }

        # MLX returns a Generator[GenerationResult] — collect results
        results = list(model_manager.custom_voice_model.generate_custom_voice(**kwargs))
        audio_np = np.array(results[0].audio)
        sr = results[0].sample_rate

        buffer = io.BytesIO()
        sf.write(buffer, audio_np, sr, format="WAV")
        buffer.seek(0)

        # Encode audio as base64 for JSON response
        audio_b64 = base64.b64encode(buffer.read()).decode("utf-8")

        return JSONResponse({
            "reply": reply,  # 原始回复文本（给用户看，保留格式）
            "audio_base64": audio_b64,
            "sample_rate": sr,
        })
    except httpx.HTTPStatusError as e:
        error_msg = f"LLM API error: HTTP {e.response.status_code}"
        print(f"[ChatTTS Error] {error_msg}")
        raise HTTPException(status_code=e.response.status_code, detail=error_msg)
    except httpx.ConnectError:
        error_msg = "无法连接到 LLM 服务，请确认 LM Studio 已启动 / Cannot connect to LLM service, please ensure LM Studio is running"
        print(f"[ChatTTS Error] {error_msg}")
        raise HTTPException(status_code=503, detail=error_msg)
    except Exception as e:
        error_msg = str(e)
        print(f"[ChatTTS Error] {error_msg}")
        raise HTTPException(status_code=500, detail=error_msg)
