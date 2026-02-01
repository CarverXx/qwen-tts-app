import axios from 'axios';

const API_BASE = '/api';

// ── Model state types ──

export type ModelState = 'unloaded' | 'loading' | 'loaded' | 'unloading';

export interface MemoryInfo {
  process_rss_mb: number;
  process_vms_mb: number;
  custom_voice_state: ModelState;
  voice_design_state: ModelState;
  mlx_active_mb: number | null;
  mlx_peak_mb: number | null;
}

export interface ProcessInfo {
  pid: number;
  name: string;
  rss_mb: number;
}

// ── Backend system API (proxied to :8000) ──

export async function getMemory(): Promise<MemoryInfo> {
  const response = await axios.get(`${API_BASE}/system/memory`);
  return response.data;
}

export async function getTopProcesses(): Promise<ProcessInfo[]> {
  const response = await axios.get(`${API_BASE}/system/processes`);
  return response.data.processes;
}

export async function loadModel(
  model: 'custom-voice' | 'voice-design'
): Promise<MemoryInfo & { status: string }> {
  const response = await axios.post(`${API_BASE}/system/models/${model}/load`);
  return response.data;
}

export async function unloadModel(
  model: 'custom-voice' | 'voice-design'
): Promise<MemoryInfo & { status: string }> {
  const response = await axios.post(`${API_BASE}/system/models/${model}/unload`);
  return response.data;
}

// ── Backend process control API (served by Vite plugin on :5173) ──

export type BackendState = 'stopped' | 'starting' | 'running' | 'stopping';

export interface BackendStatus {
  state: BackendState;
  pid: number | null;
  uptime: number | null;
  logs: string[];
  isExternal?: boolean;
}

export async function getBackendStatus(): Promise<BackendStatus> {
  const response = await axios.get('/ctrl/status');
  return response.data;
}

export async function startBackend(): Promise<BackendStatus> {
  const response = await axios.post('/ctrl/start');
  return response.data;
}

export async function stopBackend(): Promise<BackendStatus> {
  const response = await axios.post('/ctrl/stop');
  return response.data;
}
