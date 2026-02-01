import { getStorageItem, setStorageItem } from './storage';
import type { ChatSession, ChatMessage } from '../types';

const SESSIONS_KEY = 'chat-sessions';
const ACTIVE_SESSION_KEY = 'chat-active-session';
const MAX_SESSIONS = 50;

export function generateSessionId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function createNewSession(): ChatSession {
  return {
    id: generateSessionId(),
    title: '新对话 / New Chat',
    messages: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export function loadSessions(): ChatSession[] {
  const sessions = getStorageItem<ChatSession[]>(SESSIONS_KEY, []);
  // Strip stale audioUrls (blob URLs don't survive page reloads)
  return sessions.map((s) => ({
    ...s,
    messages: s.messages.map((m) => ({ ...m, audioUrl: undefined })),
  }));
}

export function saveSessions(sessions: ChatSession[]): void {
  // Cap at MAX_SESSIONS, keep most recent
  const trimmed = [...sessions]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_SESSIONS);

  // Strip audioUrls before saving (blob URLs can't be persisted)
  const cleaned = trimmed.map((s) => ({
    ...s,
    messages: s.messages.map(({ audioUrl: _au, ...rest }) => rest),
  }));

  setStorageItem(SESSIONS_KEY, cleaned);
}

export function loadActiveSessionId(): string | null {
  return getStorageItem<string | null>(ACTIVE_SESSION_KEY, null);
}

export function saveActiveSessionId(id: string): void {
  setStorageItem(ACTIVE_SESSION_KEY, id);
}

export function generateTitle(messages: ChatMessage[]): string {
  const firstUserMsg = messages.find((m) => m.role === 'user');
  if (!firstUserMsg) return '新对话 / New Chat';
  const text = firstUserMsg.content.trim();
  return text.length > 30 ? text.slice(0, 30) + '...' : text;
}
