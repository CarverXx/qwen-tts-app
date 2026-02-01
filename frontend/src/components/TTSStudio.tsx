import { useState, useRef, useCallback } from 'react';
import { Volume2, Loader2, Mic, MicOff } from 'lucide-react';
import { generateSpeech, generateVoiceDesign } from '../api/ttsApi';
import AudioPlayer from './AudioPlayer';
import { useSpeechInput, hasSpeechRecognition } from '../hooks/useSpeechInput';
import { usePersistedState } from '../hooks/usePersistedState';

const SPEAKERS = [
  'Vivian', 'Serena', 'Uncle_Fu', 'Dylan', 'Eric',
  'Ryan', 'Aiden', 'Ono_Anna', 'Sohee',
];

const LANGUAGES = [
  'Auto', 'Chinese', 'English', 'Japanese', 'Korean',
  'German', 'French', 'Russian', 'Portuguese', 'Spanish', 'Italian',
];

const VOICE_EXAMPLES = [
  { zh: '温柔的年轻女声，说话速度较慢', en: 'A gentle young female voice, speaking slowly' },
  { zh: '低沉有磁性的男声，带有英式口音', en: 'A deep magnetic male voice with British accent' },
  { zh: '活泼开朗的少女声音', en: 'A lively cheerful girl voice' },
  { zh: '沉稳的中年男声，像新闻主播', en: 'A steady middle-aged male voice, like a news anchor' },
];

type Mode = 'speaker' | 'design';

export default function TTSStudio() {
  const [mode, setMode] = usePersistedState<Mode>('tts-mode', 'speaker');
  const [text, setText] = useState('');
  const [speaker, setSpeaker] = usePersistedState('tts-speaker', 'Ryan');
  const [voiceDescription, setVoiceDescription] = usePersistedState('tts-voice-desc', '');
  const [instruct, setInstruct] = usePersistedState('tts-instruct', '');
  const [language, setLanguage] = usePersistedState('tts-language', 'Chinese');
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // ── 语音输入 for 文本框 ──
  const langRef = useRef('Chinese');
  langRef.current = language;

  const textResultRef = useRef((result: string) => {
    setText((prev) => prev + result);
  });
  // 保持回调最新
  textResultRef.current = (result: string) => {
    setText((prev) => prev + result);
  };

  const textInterimRef = useRef<((interim: string) => void) | null>(null);

  const textMic = useSpeechInput(langRef, textResultRef, textInterimRef);

  // ── 语音输入 for 声音描述框 ──
  const descResultRef = useRef((result: string) => {
    setVoiceDescription((prev) => prev + result);
  });
  descResultRef.current = (result: string) => {
    setVoiceDescription((prev) => prev + result);
  };

  const descInterimRef = useRef<((interim: string) => void) | null>(null);

  const descMic = useSpeechInput(langRef, descResultRef, descInterimRef);

  // ── 生成 ──
  const handleGenerate = useCallback(async () => {
    if (!text.trim()) {
      setError('请输入文本 / Please enter text');
      return;
    }
    if (mode === 'design' && !voiceDescription.trim()) {
      setError('请输入声音描述 / Please enter voice description');
      return;
    }

    setError('');
    setLoading(true);

    try {
      let blob: Blob;
      if (mode === 'speaker') {
        blob = await generateSpeech(text, speaker, language, instruct || undefined);
      } else {
        blob = await generateVoiceDesign(text, voiceDescription, language);
      }

      // 释放旧 URL
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(URL.createObjectURL(blob));
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('生成失败 / Generation failed');
      }
    } finally {
      setLoading(false);
    }
  }, [text, speaker, language, instruct, voiceDescription, mode, audioUrl]);

  // ── 麦克风按钮组件 ──
  const MicButton = ({ mic }: { mic: ReturnType<typeof useSpeechInput> }) => {
    if (!hasSpeechRecognition) return null;
    return (
      <button
        type="button"
        onClick={mic.toggleListening}
        className={`absolute top-2 right-2 p-1.5 rounded-lg transition-colors z-10 ${
          mic.isListening
            ? 'bg-red-600 text-white animate-pulse'
            : 'bg-gray-600/80 hover:bg-gray-500 text-gray-300'
        }`}
        title={mic.isListening ? '点击停止' : '点击语音输入'}
      >
        {mic.isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
      </button>
    );
  };

  // ── 录音状态条 ──
  const MicStatusBar = ({ mic }: { mic: ReturnType<typeof useSpeechInput> }) => {
    if (!mic.isListening && !mic.micError) return null;
    return (
      <div className="mt-1">
        {mic.isListening && (
          <div className="flex items-center gap-2 text-xs">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
            </span>
            <span className="text-red-400">{mic.micStatus || '正在聆听...'}</span>
            {mic.interimTranscript && (
              <span className="text-green-400 truncate">「{mic.interimTranscript}」</span>
            )}
          </div>
        )}
        {mic.micError && (
          <p className="text-xs text-red-400">{mic.micError}</p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* ── 模式切换 ── */}
      <div className="flex bg-gray-800 rounded-lg p-1">
        <button
          onClick={() => setMode('speaker')}
          className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
            mode === 'speaker'
              ? 'bg-green-600 text-white'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          预设音色 / Speaker
        </button>
        <button
          onClick={() => setMode('design')}
          className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${
            mode === 'design'
              ? 'bg-purple-600 text-white'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          声音设计 / Voice Design
        </button>
      </div>

      {/* ── 文本内容 ── */}
      <div>
        <label className="block text-sm text-gray-400 mb-1.5">
          文本内容 / Text Content
        </label>
        <div className="relative">
          <textarea
            value={text + (textMic.isListening ? textMic.interimTranscript : '')}
            onChange={(e) => {
              if (!textMic.isListening) setText(e.target.value);
            }}
            readOnly={textMic.isListening}
            placeholder="输入要转换为语音的文本... / Enter text to convert to speech..."
            className={`w-full bg-gray-800 border rounded-lg p-3 pr-10 text-white placeholder-gray-500 outline-none resize-y min-h-[120px] ${
              textMic.isListening
                ? 'border-red-500 ring-1 ring-red-500'
                : 'border-gray-600 focus:border-green-500 focus:ring-1 focus:ring-green-500'
            }`}
            rows={5}
          />
          <MicButton mic={textMic} />
        </div>
        <MicStatusBar mic={textMic} />
      </div>

      {/* ── 模式特定选项 ── */}
      {mode === 'speaker' ? (
        <>
          {/* Speaker 选择 */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-gray-400 mb-1.5">
                音色 / Speaker
              </label>
              <select
                value={speaker}
                onChange={(e) => setSpeaker(e.target.value)}
                className="w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2.5 text-white outline-none focus:border-green-500"
              >
                {SPEAKERS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm text-gray-400 mb-1.5">
                语言 / Language
              </label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2.5 text-white outline-none focus:border-green-500"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
          </div>

          {/* 情感/风格（可选） */}
          <div>
            <label className="block text-sm text-gray-400 mb-1.5">
              情感/风格 / Style (可选)
            </label>
            <input
              type="text"
              value={instruct}
              onChange={(e) => setInstruct(e.target.value)}
              placeholder="如：开心 / Happy, 低语 / Whispered, 沮丧 / Sad ..."
              className="w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2.5 text-white placeholder-gray-500 outline-none focus:border-green-500"
            />
          </div>
        </>
      ) : (
        <>
          {/* 声音描述 */}
          <div>
            <label className="block text-sm text-gray-400 mb-1.5">
              声音描述 / Voice Description
            </label>
            <div className="relative">
              <textarea
                value={voiceDescription + (descMic.isListening ? descMic.interimTranscript : '')}
                onChange={(e) => {
                  if (!descMic.isListening) setVoiceDescription(e.target.value);
                }}
                readOnly={descMic.isListening}
                placeholder="用自然语言描述你想要的声音... / Describe the voice you want..."
                className={`w-full bg-gray-800 border rounded-lg p-3 pr-10 text-white placeholder-gray-500 outline-none resize-y min-h-[80px] ${
                  descMic.isListening
                    ? 'border-red-500 ring-1 ring-red-500'
                    : 'border-gray-600 focus:border-purple-500 focus:ring-1 focus:ring-purple-500'
                }`}
                rows={3}
              />
              <MicButton mic={descMic} />
            </div>
            <MicStatusBar mic={descMic} />

            {/* 示例按钮 */}
            <div className="flex flex-wrap gap-2 mt-2">
              {VOICE_EXAMPLES.map((ex, i) => (
                <button
                  key={i}
                  onClick={() => setVoiceDescription(ex.zh)}
                  className="text-xs bg-gray-700 hover:bg-gray-600 text-gray-300 px-2 py-1 rounded-md transition-colors"
                  title={ex.en}
                >
                  {ex.zh}
                </button>
              ))}
            </div>
          </div>

          {/* 语言 */}
          <div>
            <label className="block text-sm text-gray-400 mb-1.5">
              语言 / Language
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2.5 text-white outline-none focus:border-purple-500"
            >
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
        </>
      )}

      {/* ── 错误 ── */}
      {error && (
        <div className="bg-red-900/50 border border-red-500 text-red-300 rounded-lg p-2 text-sm">
          {error}
        </div>
      )}

      {/* ── 生成按钮 ── */}
      <button
        onClick={handleGenerate}
        disabled={loading || !text.trim() || (mode === 'design' && !voiceDescription.trim())}
        className={`w-full flex items-center justify-center gap-2 py-3 rounded-lg font-medium transition-colors ${
          mode === 'speaker'
            ? 'bg-green-600 hover:bg-green-700'
            : 'bg-purple-600 hover:bg-purple-700'
        } text-white disabled:bg-gray-600 disabled:cursor-not-allowed`}
      >
        {loading ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            生成中... / Generating...
          </>
        ) : (
          <>
            <Volume2 className="w-5 h-5" />
            生成语音 / Generate Speech
          </>
        )}
      </button>

      {/* ── 音频播放器 ── */}
      {audioUrl && (
        <AudioPlayer audioUrl={audioUrl} label="生成结果 / Generated Audio" />
      )}
    </div>
  );
}
