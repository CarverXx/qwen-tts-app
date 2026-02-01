import { useState, useEffect } from 'react';
import { Volume2, MessageCircle, Cpu, Activity, AlertCircle } from 'lucide-react';
import TTSStudio from './components/TTSStudio';
import ChatPanel from './components/ChatPanel';
import SystemPanel from './components/SystemPanel';
import { getHealth } from './api/ttsApi';

type Tab = 'tts' | 'chat' | 'system';

interface HealthStatus {
  status: string;
  custom_voice_loaded: boolean;
  voice_design_loaded: boolean;
  backend: string;
  // Memory info (from extended health endpoint)
  process_rss_mb?: number;
  custom_voice_state?: string;
  voice_design_state?: string;
  mlx_active_mb?: number | null;
  mlx_peak_mb?: number | null;
}

function App() {
  const [activeTab, setActiveTab] = useState<Tab>('tts');
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthError, setHealthError] = useState(false);

  useEffect(() => {
    const checkHealth = () => {
      getHealth()
        .then((data) => {
          setHealth(data);
          setHealthError(false);
        })
        .catch(() => {
          setHealth(null);
          setHealthError(true);
        });
    };
    checkHealth();
    const interval = setInterval(checkHealth, 30000);
    return () => clearInterval(interval);
  }, []);

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'tts', label: '语音合成 / TTS Studio', icon: <Volume2 className="w-4 h-4" /> },
    { id: 'chat', label: 'AI 对话 / Chat', icon: <MessageCircle className="w-4 h-4" /> },
    { id: 'system', label: '系统监控 / System', icon: <Cpu className="w-4 h-4" /> },
  ];

  // Build compact header status text
  const getHeaderStatus = () => {
    if (!health) return null;

    const backend = health.backend.toUpperCase();
    const rss = health.process_rss_mb
      ? `${(health.process_rss_mb / 1024).toFixed(1)}GB`
      : '...';
    const cv = health.custom_voice_loaded ? 'CV' : '--';
    const vd = health.voice_design_loaded ? 'VD' : '--';

    return `${backend} | RSS ${rss} | ${cv} / ${vd}`;
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      {/* Header */}
      <header className="bg-gray-800/80 backdrop-blur-sm border-b border-gray-700 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
                Qwen3-TTS Studio
              </h1>
              <p className="text-sm text-gray-400 mt-0.5">
                本地语音合成工作台 / Local Text-to-Speech Workstation
              </p>
            </div>

            {/* Health status */}
            <div className="flex items-center gap-2">
              {healthError ? (
                <div className="flex items-center gap-1.5 text-red-400 text-xs">
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>后端离线 / Backend Offline</span>
                </div>
              ) : health ? (
                <div className="flex items-center gap-1.5 text-green-400 text-xs font-mono">
                  <Activity className="w-3.5 h-3.5" />
                  <span>{getHeaderStatus()}</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-yellow-400 text-xs">
                  <Activity className="w-3.5 h-3.5 animate-pulse" />
                  <span>连接中... / Connecting...</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-4xl mx-auto px-4 py-6">
        {/* Tab navigation */}
        <div className="flex border-b border-gray-700 mb-6">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-blue-500 text-blue-400'
                  : 'border-transparent text-gray-400 hover:text-gray-200 hover:border-gray-500'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab content — 用 display 隐藏，不卸载组件，保持 state */}
        <div className="bg-gray-800/50 border border-gray-700 rounded-xl p-6">
          <div style={{ display: activeTab === 'tts' ? 'block' : 'none' }}>
            <TTSStudio />
          </div>
          <div style={{ display: activeTab === 'chat' ? 'block' : 'none' }}>
            <ChatPanel />
          </div>
          <div style={{ display: activeTab === 'system' ? 'block' : 'none' }}>
            <SystemPanel active={activeTab === 'system'} />
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="text-center text-gray-500 text-xs py-4">
        Powered by Qwen3-TTS &amp; LM Studio | Running on Apple M4 Max
      </footer>
    </div>
  );
}

export default App;
