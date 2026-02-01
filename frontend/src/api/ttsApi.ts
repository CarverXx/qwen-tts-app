import axios from 'axios';

const API_BASE = '/api';

// Long timeout: TTS synthesis can take minutes for long text
const LONG_TIMEOUT = 60_000_000; // ~16.7 hours — effectively no timeout for LLM + TTS

export async function generateSpeech(
  text: string,
  speaker: string,
  language: string,
  instruct?: string
): Promise<Blob> {
  const response = await axios.post(
    `${API_BASE}/tts/generate`,
    { text, speaker, language, instruct: instruct || undefined },
    { responseType: 'blob', timeout: LONG_TIMEOUT }
  );
  return response.data;
}

export async function generateVoiceDesign(
  text: string,
  instruct: string,
  language: string
): Promise<Blob> {
  const response = await axios.post(
    `${API_BASE}/tts/voice-design`,
    { text, instruct, language },
    { responseType: 'blob', timeout: LONG_TIMEOUT }
  );
  return response.data;
}

export async function getSpeakers(): Promise<string[]> {
  const response = await axios.get(`${API_BASE}/tts/speakers`);
  return response.data.speakers;
}

export async function getLanguages(): Promise<string[]> {
  const response = await axios.get(`${API_BASE}/tts/languages`);
  return response.data.languages;
}

export async function getHealth(): Promise<{
  status: string;
  custom_voice_loaded: boolean;
  voice_design_loaded: boolean;
  backend: string;
}> {
  const response = await axios.get(`${API_BASE}/health`);
  return response.data;
}
