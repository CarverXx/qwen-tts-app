import os
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env"))


class Settings:
    # Model paths (HF hub names or local paths)
    custom_voice_model: str = os.getenv("CUSTOM_VOICE_MODEL", "Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice")
    voice_design_model: str = os.getenv("VOICE_DESIGN_MODEL", "Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign")

    # Server
    host: str = "0.0.0.0"
    port: int = 8000

    # LLM API (supports any OpenAI-compatible endpoint: LM Studio, ZhipuAI, OpenAI, etc.)
    # Falls back to legacy GLM_* env vars for backward compatibility
    llm_api_key: str = os.getenv("LLM_API_KEY", os.getenv("GLM_API_KEY", ""))
    llm_base_url: str = os.getenv("LLM_BASE_URL", os.getenv("GLM_BASE_URL", "https://open.bigmodel.cn/api/paas/v4/"))
    llm_model: str = os.getenv("LLM_MODEL", os.getenv("GLM_MODEL", "glm-4"))
    llm_max_tokens: int = int(os.getenv("LLM_MAX_TOKENS", "2048"))

    # HuggingFace
    hf_token: str = os.getenv("HF_TOKEN", "")

    # Audio output
    output_dir: str = os.path.join(os.path.dirname(os.path.dirname(__file__)), "output")


settings = Settings()
