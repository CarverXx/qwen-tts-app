import { useState, useRef, useEffect, useCallback } from 'react';
import { Send, Loader2, Volume2, VolumeX, Mic, MicOff, Square } from 'lucide-react';
import { chatTTS, chatCompletions, type ChatMessage as ApiChatMessage } from '../api/chatApi';
import AudioPlayer from './AudioPlayer';
import SessionList from './SessionList';
import { useSpeechInput, hasSpeechRecognition } from '../hooks/useSpeechInput';
import { usePersistedState } from '../hooks/usePersistedState';
import {
  loadSessions,
  saveSessions,
  loadActiveSessionId,
  saveActiveSessionId,
  createNewSession,
  generateTitle,
} from '../utils/sessions';
import type { ChatMessage, ChatSession } from '../types';
import axios from 'axios';

const SPEAKERS = [
  'Vivian', 'Serena', 'Uncle_Fu', 'Dylan', 'Eric',
  'Ryan', 'Aiden', 'Ono_Anna', 'Sohee',
];

export default function ChatPanel() {
  // ── Session state ──
  const [sessions, setSessions] = useState<ChatSession[]>(() => {
    const saved = loadSessions();
    if (saved.length === 0) {
      return [createNewSession()];
    }
    return saved;
  });

  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    const savedId = loadActiveSessionId();
    const saved = loadSessions();
    if (savedId && saved.some((s) => s.id === savedId)) return savedId;
    return saved.length > 0 ? saved[0].id : sessions[0].id;
  });

  // ── Persisted settings ──
  const [voiceEnabled, setVoiceEnabled] = usePersistedState('chat-voice-enabled', true);
  const [speaker, setSpeaker] = usePersistedState('chat-speaker', 'Ryan');
  const [language, setLanguage] = usePersistedState('chat-language', 'Chinese');
  const [speed, setSpeed] = usePersistedState('chat-speed', 'normal');

  // ── Ephemeral state ──
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // ── Derived: current session's messages ──
  const activeSession = sessions.find((s) => s.id === activeSessionId);
  const messages: ChatMessage[] = activeSession?.messages ?? [];

  // ── Refs（避免闭包陈旧）──
  const loadingRef = useRef(false);
  const voiceEnabledRef = useRef(true);
  const speakerRef = useRef('Ryan');
  const languageRef = useRef('Chinese');
  const speedRef = useRef('normal');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const sessionsRef = useRef(sessions);
  const activeSessionIdRef = useRef(activeSessionId);

  // 同步 state → ref
  loadingRef.current = loading;
  voiceEnabledRef.current = voiceEnabled;
  speakerRef.current = speaker;
  languageRef.current = language;
  speedRef.current = speed;
  sessionsRef.current = sessions;
  activeSessionIdRef.current = activeSessionId;

  // ── Persist sessions to localStorage ──
  useEffect(() => {
    saveSessions(sessions);
  }, [sessions]);

  useEffect(() => {
    saveActiveSessionId(activeSessionId);
  }, [activeSessionId]);

  // ── 自动滚动 ──
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // ════════════════════════════════════════════════
  // Session management helpers
  // ════════════════════════════════════════════════
  const updateCurrentSessionMessages = useCallback(
    (newMessages: ChatMessage[]) => {
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== activeSessionIdRef.current) return s;
          return {
            ...s,
            messages: newMessages,
            updatedAt: Date.now(),
            title: newMessages.length > 0 ? generateTitle(newMessages) : s.title,
          };
        }),
      );
    },
    [],
  );

  // 带显式 session ID 的更新函数 — 用于 doSend，防止切换 session 时响应写入错误的 session
  const updateSessionMessages = useCallback(
    (sessionId: string, newMessages: ChatMessage[]) => {
      setSessions((prev) =>
        prev.map((s) => {
          if (s.id !== sessionId) return s;
          return {
            ...s,
            messages: newMessages,
            updatedAt: Date.now(),
            title: newMessages.length > 0 ? generateTitle(newMessages) : s.title,
          };
        }),
      );
    },
    [],
  );

  const handleNewSession = useCallback(() => {
    const newSession = createNewSession();
    setSessions((prev) => [...prev, newSession]);
    setActiveSessionId(newSession.id);
    setInput('');
    setError('');
  }, []);

  const handleSelectSession = useCallback((id: string) => {
    setActiveSessionId(id);
    setInput('');
    setError('');
  }, []);

  const handleDeleteSession = useCallback(
    (id: string) => {
      setSessions((prev) => {
        const filtered = prev.filter((s) => s.id !== id);
        if (filtered.length === 0) {
          const newSession = createNewSession();
          setActiveSessionId(newSession.id);
          return [newSession];
        }
        if (id === activeSessionIdRef.current) {
          setActiveSessionId(filtered[0].id);
        }
        return filtered;
      });
    },
    [],
  );

  // ════════════════════════════════════════════════
  // 核心发送函数 — 用 ref 读取最新 state
  // ════════════════════════════════════════════════
  const doSend = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || loadingRef.current) return;

      // 在入口捕获 session ID — 即使用户中途切换 session，响应也会写入正确的 session
      const sessionId = activeSessionIdRef.current;

      setInput('');
      setError('');

      // Get current session's messages via ref
      const currentSession = sessionsRef.current.find(
        (s) => s.id === sessionId,
      );
      const currentMessages = currentSession?.messages ?? [];

      const newMessages: ChatMessage[] = [
        ...currentMessages,
        { role: 'user', content: trimmed },
      ];
      updateSessionMessages(sessionId, newMessages);
      setLoading(true);
      loadingRef.current = true;

      try {
        const history: ApiChatMessage[] = currentMessages.map((m) => ({
          role: m.role,
          content: m.content,
        }));

        if (voiceEnabledRef.current) {
          const result = await chatTTS(
            trimmed,
            speakerRef.current,
            languageRef.current,
            speedRef.current,
            history,
          );

          const binaryStr = atob(result.audio_base64);
          const bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i++) {
            bytes[i] = binaryStr.charCodeAt(i);
          }
          const blob = new Blob([bytes], { type: 'audio/wav' });
          const audioUrl = URL.createObjectURL(blob);

          const finalMessages: ChatMessage[] = [
            ...newMessages,
            { role: 'assistant', content: result.reply, audioUrl },
          ];
          updateSessionMessages(sessionId, finalMessages);
        } else {
          const reply = await chatCompletions(trimmed, history);
          const finalMessages: ChatMessage[] = [
            ...newMessages,
            { role: 'assistant', content: reply },
          ];
          updateSessionMessages(sessionId, finalMessages);
        }
      } catch (err: unknown) {
        let msg = '发送失败 / Send failed';
        if (axios.isAxiosError(err) && err.response?.data?.detail) {
          msg = err.response.data.detail;
        } else if (err instanceof Error) {
          msg = err.message;
        }
        setError(msg);
      } finally {
        setLoading(false);
        loadingRef.current = false;
      }
    },
    [updateSessionMessages],
  );

  // ── 语音输入 hook ──
  const onSpeechResultRef = useRef((text: string) => {
    doSend(text);
  });
  onSpeechResultRef.current = (text: string) => {
    doSend(text);
  };

  const mic = useSpeechInput(languageRef, onSpeechResultRef);

  // ── 键盘 Enter 发送 ──
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      doSend(input);
    }
  };

  return (
    <div className="flex flex-col h-[600px]">
      {/* ── Session 标签栏 ── */}
      <SessionList
        sessions={sessions}
        activeSessionId={activeSessionId}
        onSelect={handleSelectSession}
        onNew={handleNewSession}
        onDelete={handleDeleteSession}
      />

      {/* ── 设置栏 ── */}
      <div className="flex items-center gap-3 mb-4 p-3 bg-gray-800 rounded-lg flex-wrap">
        <button
          onClick={() => setVoiceEnabled(!voiceEnabled)}
          className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm transition-colors ${
            voiceEnabled
              ? 'bg-green-600 hover:bg-green-700 text-white'
              : 'bg-gray-600 hover:bg-gray-700 text-gray-300'
          }`}
        >
          {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          {voiceEnabled ? '语音回复 ON' : '语音回复 OFF'}
        </button>

        {voiceEnabled && (
          <>
            <select
              value={speaker}
              onChange={(e) => setSpeaker(e.target.value)}
              className="bg-gray-700 border border-gray-600 rounded-lg px-2 py-1.5 text-sm text-white outline-none"
            >
              {SPEAKERS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="bg-gray-700 border border-gray-600 rounded-lg px-2 py-1.5 text-sm text-white outline-none"
            >
              <option value="Auto">Auto</option>
              <option value="Chinese">Chinese</option>
              <option value="English">English</option>
              <option value="Japanese">Japanese</option>
              <option value="Korean">Korean</option>
            </select>
            <select
              value={speed}
              onChange={(e) => setSpeed(e.target.value)}
              className="bg-gray-700 border border-gray-600 rounded-lg px-2 py-1.5 text-sm text-white outline-none"
              title="语速 / Speech Speed"
            >
              <option value="slow">🐢 慢速</option>
              <option value="normal">🔊 正常</option>
              <option value="fast">⚡ 快速</option>
            </select>
          </>
        )}

        <button
          onClick={() => updateCurrentSessionMessages([])}
          className="ml-auto text-xs text-gray-400 hover:text-white transition-colors"
        >
          清空对话 / Clear
        </button>
      </div>

      {/* ── 消息列表 ── */}
      <div className="flex-1 overflow-y-auto space-y-4 mb-4 pr-2">
        {messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-gray-500 gap-2">
            <p>开始对话吧！/ Start chatting!</p>
            {hasSpeechRecognition && (
              <p className="text-xs text-gray-600">
                点击麦克风说话，说完自动发送 / Click mic to speak, auto-sends when done
              </p>
            )}
          </div>
        )}

        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[80%] rounded-2xl px-4 py-2.5 ${
                msg.role === 'user'
                  ? 'bg-blue-600 text-white rounded-br-md'
                  : 'bg-gray-700 text-gray-200 rounded-bl-md'
              }`}
            >
              <p className="whitespace-pre-wrap">{msg.content}</p>
              {msg.audioUrl && (
                <AudioPlayer
                  audioUrl={msg.audioUrl}
                  autoPlay={i === messages.length - 1}
                />
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-gray-700 rounded-2xl rounded-bl-md px-4 py-3">
              <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* ── 错误 ── */}
      {(error || mic.micError) && (
        <div className="bg-red-900/50 border border-red-500 text-red-300 rounded-lg p-2 text-sm mb-3">
          {error || mic.micError}
        </div>
      )}

      {/* ── 录音状态栏 ── */}
      {mic.isListening && (
        <div className="flex items-center gap-2 mb-2 px-2">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500" />
          </span>
          <span className="text-sm text-red-400 font-medium">
            {mic.micStatus || '正在聆听...'}
          </span>
          {mic.interimTranscript && (
            <span className="text-sm text-green-400 font-medium truncate max-w-[50%] ml-1">
              「{mic.interimTranscript}」
            </span>
          )}
          <button
            onClick={mic.stopListening}
            className="ml-auto flex items-center gap-1 px-2 py-1 bg-red-600 hover:bg-red-700 text-white text-xs rounded-lg transition-colors"
          >
            <Square className="w-3 h-3" />
            停止发送
          </button>
        </div>
      )}

      {/* ── 输入区域 ── */}
      <div className="flex gap-2">
        {hasSpeechRecognition && (
          <button
            onClick={mic.toggleListening}
            disabled={loading}
            className={`p-3 rounded-lg transition-colors select-none ${
              mic.isListening
                ? 'bg-red-600 text-white animate-pulse'
                : 'bg-gray-700 hover:bg-gray-600 text-gray-300'
            } disabled:bg-gray-600 disabled:cursor-not-allowed`}
            title={mic.isListening ? '点击停止发送' : '点击开始说话'}
          >
            {mic.isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>
        )}

        <textarea
          value={mic.isListening ? mic.interimTranscript : input}
          onChange={(e) => {
            if (!mic.isListening) setInput(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          placeholder={mic.isListening ? '正在聆听...' : '输入消息... / Type message... (Enter 发送)'}
          readOnly={mic.isListening}
          className={`flex-1 bg-gray-800 border rounded-lg p-3 text-white placeholder-gray-500 outline-none resize-none h-12 max-h-32 ${
            mic.isListening
              ? 'border-red-500 ring-1 ring-red-500'
              : 'border-gray-600 focus:border-green-500 focus:ring-1 focus:ring-green-500'
          }`}
          rows={1}
        />
        <button
          onClick={() => doSend(input)}
          disabled={loading || !input.trim()}
          className="bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white p-3 rounded-lg transition-colors"
        >
          <Send className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
