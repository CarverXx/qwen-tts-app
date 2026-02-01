import { useEffect, useRef, useState } from 'react';
import { Play, Pause, Square, Download } from 'lucide-react';

interface AudioPlayerProps {
  audioUrl: string | null;
  label?: string;
  autoPlay?: boolean;
}

export default function AudioPlayer({ audioUrl, label, autoPlay = false }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    if (!audioRef.current || !audioUrl) return;

    setProgress(0);
    setIsPlaying(false);

    if (autoPlay) {
      // 等 audio 元素加载新 src 后再播放
      const audio = audioRef.current;
      const tryPlay = () => {
        audio.play()
          .then(() => setIsPlaying(true))
          .catch((err) => {
            console.warn('[AudioPlayer] Auto-play blocked:', err.message);
            setIsPlaying(false);
          });
      };

      // 如果已经 ready 直接播放，否则等 canplay 事件
      if (audio.readyState >= 2) {
        tryPlay();
      } else {
        const handler = () => {
          tryPlay();
          audio.removeEventListener('canplay', handler);
        };
        audio.addEventListener('canplay', handler);
        return () => audio.removeEventListener('canplay', handler);
      }
    } else {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [audioUrl, autoPlay]);

  if (!audioUrl) return null;

  const handlePlay = () => {
    if (audioRef.current) {
      audioRef.current.play();
      setIsPlaying(true);
    }
  };

  const handlePause = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
  };

  const handleStop = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPlaying(false);
      setProgress(0);
    }
  };

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = audioUrl;
    a.download = `tts_output_${Date.now()}.wav`;
    a.click();
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="bg-gray-800 rounded-xl p-4 mt-4">
      {label && <p className="text-sm text-gray-400 mb-2">{label}</p>}
      <audio
        ref={audioRef}
        src={audioUrl}
        onTimeUpdate={() => {
          if (audioRef.current) {
            setProgress(audioRef.current.currentTime);
          }
        }}
        onLoadedMetadata={() => {
          if (audioRef.current) {
            setDuration(audioRef.current.duration);
          }
        }}
        onEnded={() => {
          setIsPlaying(false);
          setProgress(0);
        }}
      />

      {/* Progress bar */}
      <div className="w-full bg-gray-700 rounded-full h-1.5 mb-3">
        <div
          className="bg-blue-500 h-1.5 rounded-full transition-all"
          style={{ width: duration > 0 ? `${(progress / duration) * 100}%` : '0%' }}
        />
      </div>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {!isPlaying ? (
            <button
              onClick={handlePlay}
              className="p-2 bg-blue-600 hover:bg-blue-700 rounded-full transition-colors"
              title="Play / 播放"
            >
              <Play className="w-4 h-4 text-white" />
            </button>
          ) : (
            <button
              onClick={handlePause}
              className="p-2 bg-yellow-600 hover:bg-yellow-700 rounded-full transition-colors"
              title="Pause / 暂停"
            >
              <Pause className="w-4 h-4 text-white" />
            </button>
          )}
          <button
            onClick={handleStop}
            className="p-2 bg-gray-600 hover:bg-gray-700 rounded-full transition-colors"
            title="Stop / 停止"
          >
            <Square className="w-4 h-4 text-white" />
          </button>
          <button
            onClick={handleDownload}
            className="p-2 bg-green-600 hover:bg-green-700 rounded-full transition-colors"
            title="Download / 下载"
          >
            <Download className="w-4 h-4 text-white" />
          </button>
        </div>

        <span className="text-sm text-gray-400">
          {formatTime(progress)} / {formatTime(duration)}
        </span>
      </div>
    </div>
  );
}
