# Qwen3-TTS Studio

A local text-to-speech workstation powered by [Qwen3-TTS](https://huggingface.co/Qwen/Qwen3-TTS) and optimized for **Apple Silicon** with [MLX](https://github.com/ml-explore/mlx).

Features a React frontend with real-time TTS synthesis, voice design, AI chat with voice replies, and a system monitoring panel — all running locally on your Mac.

## Features

- **Text-to-Speech** — 9 built-in speakers, 11 languages, adjustable speed via natural language instructions
- **Voice Design** — Create custom voices by describing them in natural language
- **AI Chat with Voice** — Chat with a local LLM and hear replies spoken aloud (via any OpenAI-compatible API)
- **Multi-Session Chat** — Multiple independent chat sessions with localStorage persistence
- **System Monitor** — Real-time MLX memory usage, model load/unload controls, process list, backend logs
- **Backend Lifecycle** — Vite plugin auto-manages the Python backend process (detects external instances, avoids port conflicts)
- **MLX Optimized** — 4-bit / 8-bit quantized models via `mlx-audio` for fast inference on Apple Silicon

## Requirements

- **macOS** with Apple Silicon (M1 / M2 / M3 / M4)
- **Python** 3.12+
- **Node.js** 18+
- A local LLM server for AI Chat (e.g., [LM Studio](https://lmstudio.ai/), [Ollama](https://ollama.com/)) — optional, only needed for the Chat tab

## Quick Start

### 1. Clone

```bash
git clone https://github.com/carverx/qwen-tts-app.git
cd qwen-tts-app
```

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env — fill in your HuggingFace token and LLM settings
```

### 3. Install backend dependencies

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 4. Install frontend dependencies

```bash
cd frontend
npm install
```

### 5. Run

```bash
npm run dev
```

This starts the Vite dev server on `http://localhost:5173`. The backend (FastAPI on port 8000) can be started from the **System Monitor** tab in the UI, or it will be auto-managed by the Vite plugin.

> **First launch**: Models will be automatically downloaded from HuggingFace Hub (~1-2 GB). This only happens once.

## Project Structure

```
qwen-tts-app/
├── backend/
│   ├── main.py              # FastAPI app entry point
│   ├── config.py             # Environment-based settings
│   ├── model_manager.py      # MLX model loading / unloading / memory
│   ├── schemas.py            # Pydantic request/response models
│   ├── utils.py              # Audio utilities
│   └── routers/
│       ├── tts.py            # TTS generation endpoints
│       ├── chat.py           # AI chat + TTS endpoint
│       └── system.py         # System monitoring endpoints
├── frontend/
│   ├── src/
│   │   ├── App.tsx           # Main app with tab navigation
│   │   ├── components/
│   │   │   ├── TTSStudio.tsx     # TTS synthesis UI
│   │   │   ├── ChatPanel.tsx     # AI chat UI with voice
│   │   │   ├── SessionList.tsx   # Multi-session sidebar
│   │   │   ├── SystemPanel.tsx   # System monitor panel
│   │   │   └── AudioPlayer.tsx   # Audio playback component
│   │   ├── api/                  # API client modules
│   │   ├── hooks/                # Custom React hooks
│   │   ├── types/                # TypeScript types
│   │   └── utils/                # Session & storage helpers
│   ├── vite-backend-plugin.ts    # Vite plugin for backend lifecycle
│   ├── vite.config.ts
│   └── package.json
├── .env.example              # Environment template (safe to commit)
├── .gitignore
├── requirements.txt
└── README.md
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| TTS Engine | [Qwen3-TTS 1.7B](https://huggingface.co/Qwen/Qwen3-TTS) via [mlx-audio](https://github.com/lucasnewman/mlx-audio) |
| ML Backend | [MLX](https://github.com/ml-explore/mlx) (Apple Silicon native) |
| API Server | [FastAPI](https://fastapi.tiangolo.com/) + Uvicorn |
| Frontend | [React](https://react.dev/) 19 + [TypeScript](https://www.typescriptlang.org/) |
| Build Tool | [Vite](https://vite.dev/) 7 |
| Styling | [Tailwind CSS](https://tailwindcss.com/) 4 |
| LLM Integration | Any OpenAI-compatible API (LM Studio, Ollama, etc.) |

## Models

The app uses quantized MLX models from HuggingFace Hub for fast inference:

| Model | Quantization | Size | Purpose |
|-------|-------------|------|---------|
| [Qwen3-TTS CustomVoice 4-bit](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-4bit) | 4-bit | ~1.1 GB | Built-in speaker voices |
| [Qwen3-TTS VoiceDesign 8-bit](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-8bit) | 8-bit | ~1.8 GB | Custom voice creation |

Models are downloaded automatically on first use. You can also load/unload them manually from the System Monitor tab.

## License

MIT
