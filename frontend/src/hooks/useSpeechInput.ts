import { useState, useRef, useCallback } from 'react';

// ── Web Speech API types ──
interface SpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  onaudiostart: (() => void) | null;
  onspeechstart: (() => void) | null;
}

function getSpeechRecognition(): (new () => SpeechRecognitionInstance) | null {
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition || w.webkitSpeechRecognition) as
    | (new () => SpeechRecognitionInstance)
    | null;
}

// ── Language → BCP-47 map ──
const LANG_MAP: Record<string, string> = {
  Auto: 'zh-CN',
  Chinese: 'zh-CN',
  English: 'en-US',
  Japanese: 'ja-JP',
  Korean: 'ko-KR',
  German: 'de-DE',
  French: 'fr-FR',
  Russian: 'ru-RU',
  Portuguese: 'pt-BR',
  Spanish: 'es-ES',
  Italian: 'it-IT',
};

export const hasSpeechRecognition = !!getSpeechRecognition();

export interface UseSpeechInputReturn {
  isListening: boolean;
  interimTranscript: string;
  micStatus: string;
  micError: string;
  toggleListening: () => void;
  stopListening: () => void;
}

/**
 * 通用语音输入 hook。
 *
 * - 没有自动停止计时器，一直等到用户手动点击停止
 * - 浏览器自动结束时（no-speech 超时等）会自动重启识别
 * - 停止时保留所有已识别文字（包括未 final 的中间文字）
 *
 * @param languageRef  — ref 指向当前语言（避免闭包陈旧）
 * @param onResultRef  — 识别完成时的回调 ref，传回最终文字
 * @param onInterimRef — (可选) 实时中间文字回调 ref
 */
export function useSpeechInput(
  languageRef: React.RefObject<string>,
  onResultRef: React.RefObject<(text: string) => void>,
  onInterimRef?: React.RefObject<((text: string) => void) | null>,
): UseSpeechInputReturn {
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [micStatus, setMicStatus] = useState('');
  const [micError, setMicError] = useState('');

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const finalTextRef = useRef('');
  const interimRef = useRef('');          // 追踪最新的 interim 文字（同步值）
  const isListeningRef = useRef(false);

  // ── 停止并返回结果 ──
  const doStop = useCallback((shouldFire: boolean) => {
    isListeningRef.current = false;
    setIsListening(false);
    setMicStatus('');

    if (recognitionRef.current) {
      try { recognitionRef.current.abort(); } catch { /* ignore */ }
      recognitionRef.current = null;
    }

    if (shouldFire) {
      // 把还没被标记为 final 的中间文字也保留下来
      finalTextRef.current += interimRef.current;
      interimRef.current = '';
      setInterimTranscript('');

      const text = finalTextRef.current.trim();
      if (text) {
        onResultRef.current?.(text);
      } else {
        setMicError('未识别到语音，请重试 / No speech recognized');
      }
    } else {
      interimRef.current = '';
      setInterimTranscript('');
    }
  }, [onResultRef]);

  // ── 创建并启动识别实例 ──
  const startRecognition = useCallback(() => {
    const SpeechRecognition = getSpeechRecognition();
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = LANG_MAP[languageRef.current ?? 'Chinese'] || 'zh-CN';

    recognition.onaudiostart = () => {
      setMicStatus('请说话...');
    };

    recognition.onspeechstart = () => {
      setMicStatus('正在识别...');
    };

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      // 不设置任何静默计时器 — 一直等到手动停止
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTextRef.current += transcript;
        } else {
          interim += transcript;
        }
      }
      interimRef.current = interim;
      setInterimTranscript(interim);
      setMicStatus('正在识别...');
      onInterimRef?.current?.(finalTextRef.current + interim);
    };

    recognition.onerror = (event: { error: string }) => {
      console.error('[Mic] Error:', event.error);

      if (event.error === 'not-allowed') {
        setMicError('请允许麦克风权限');
        doStop(false);
      } else if (event.error === 'no-speech') {
        // 没检测到语音 — 浏览器可能即将 onend，由 onend 重启
        setMicStatus('等待语音...');
      } else if (event.error === 'network') {
        setMicError('网络错误：语音识别需要联网');
        doStop(false);
      } else if (event.error === 'aborted') {
        // 手动 abort，不做处理
      } else {
        setMicStatus(`错误: ${event.error}`);
      }
    };

    recognition.onend = () => {
      if (!isListeningRef.current) return;

      // 浏览器自动结束（no-speech 超时、网络断开等），但用户没点停止
      // → 自动重启识别，实现"无限等待"
      console.log('[Mic] Browser ended recognition, restarting...');
      setMicStatus('等待语音...');
      try {
        recognition.start();
      } catch {
        // 重启失败，才真正结束
        console.error('[Mic] Failed to restart recognition');
        doStop(true);
      }
    };

    try {
      recognition.start();
      // 不设置任何最大时限计时器
    } catch {
      setMicError('启动语音识别失败');
      setMicStatus('');
      isListeningRef.current = false;
      setIsListening(false);
    }
  }, [languageRef, doStop, onInterimRef]);

  // ── 切换录音 ──
  const toggleListening = useCallback(() => {
    if (isListeningRef.current) {
      doStop(true);
      return;
    }

    const SpeechRecognition = getSpeechRecognition();
    if (!SpeechRecognition) {
      setMicError('浏览器不支持语音识别，请使用 Chrome');
      return;
    }

    // 重置
    finalTextRef.current = '';
    interimRef.current = '';
    setInterimTranscript('');
    setMicError('');
    setMicStatus('初始化...');

    isListeningRef.current = true;
    setIsListening(true);

    startRecognition();
  }, [doStop, startRecognition]);

  const stopListening = useCallback(() => {
    if (isListeningRef.current) doStop(true);
  }, [doStop]);

  return { isListening, interimTranscript, micStatus, micError, toggleListening, stopListening };
}
