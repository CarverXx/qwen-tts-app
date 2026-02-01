import axios from 'axios';

const API_BASE = '/api';

// Long timeout: LLM generation + TTS synthesis can take minutes for long text
const LONG_TIMEOUT = 60_000_000; // ~16.7 hours — effectively no timeout for LLM + TTS

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ChatTTSResponse {
  reply: string;
  audio_base64: string;
  sample_rate: number;
}

export async function chatCompletions(
  message: string,
  history?: ChatMessage[],
  systemPrompt?: string
): Promise<string> {
  const response = await axios.post(
    `${API_BASE}/chat/completions`,
    { message, history, system_prompt: systemPrompt },
    { timeout: LONG_TIMEOUT },
  );
  return response.data.reply;
}

export async function chatTTS(
  message: string,
  speaker: string,
  language: string,
  speed: string,
  history?: ChatMessage[],
  systemPrompt?: string
): Promise<ChatTTSResponse> {
  const response = await axios.post(
    `${API_BASE}/chat/tts`,
    { message, speaker, language, speed, history, system_prompt: systemPrompt },
    { timeout: LONG_TIMEOUT },
  );
  return response.data;
}
