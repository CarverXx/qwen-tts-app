import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Power, PowerOff, Loader2, RefreshCw, ChevronDown, ChevronUp,
  Play, Square, Terminal,
} from 'lucide-react';
import {
  getMemory, getTopProcesses, loadModel, unloadModel,
  getBackendStatus, startBackend, stopBackend,
  type MemoryInfo, type ModelState, type ProcessInfo,
  type BackendState,
} from '../api/systemApi';

// ── Helpers ──

function formatMb(mb: number): string {
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  return `${mb.toFixed(0)} MB`;
}

function formatUptime(seconds: number | null): string {
  if (!seconds) return '';
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}

function stateLabel(state: ModelState): string {
  switch (state) {
    case 'loaded': return '已加载 / Loaded';
    case 'loading': return '加载中... / Loading...';
    case 'unloaded': return '未加载 / Unloaded';
    case 'unloading': return '卸载中... / Unloading...';
  }
}

function stateDotColor(state: ModelState): string {
  switch (state) {
    case 'loaded': return 'bg-green-500';
    case 'loading':
    case 'unloading': return 'bg-yellow-500 animate-pulse';
    case 'unloaded': return 'bg-gray-500';
  }
}

function backendDotColor(state: BackendState): string {
  switch (state) {
    case 'running': return 'bg-green-500';
    case 'starting':
    case 'stopping': return 'bg-yellow-500 animate-pulse';
    case 'stopped': return 'bg-gray-500';
  }
}

function backendStateLabel(state: BackendState): string {
  switch (state) {
    case 'running': return '运行中 / Running';
    case 'starting': return '启动中... / Starting...';
    case 'stopping': return '停止中... / Stopping...';
    case 'stopped': return '已停止 / Stopped';
  }
}

const MAX_MEMORY_MB = 128 * 1024; // 128 GB for M4 Max

// ── MemoryBar sub-component ──

function MemoryBar({ label, valueMb, color }: {
  label: string;
  valueMb: number;
  color: string;
}) {
  const pct = Math.min((valueMb / MAX_MEMORY_MB) * 100, 100);
  return (
    <div className="mb-3">
      <div className="flex justify-between text-xs text-gray-400 mb-1">
        <span>{label}</span>
        <span>{formatMb(valueMb)}</span>
      </div>
      <div className="w-full bg-gray-700 rounded-full h-2.5">
        <div
          className={`h-2.5 rounded-full transition-all duration-700 ${color}`}
          style={{ width: `${Math.max(pct, 0.5)}%` }}
        />
      </div>
    </div>
  );
}

// ── Main Component ──

interface SystemPanelProps {
  active: boolean;
}

export default function SystemPanel({ active }: SystemPanelProps) {
  // Backend process state (from Vite plugin)
  const [backendState, setBackendState] = useState<BackendState>('stopped');
  const [backendPid, setBackendPid] = useState<number | null>(null);
  const [backendUptime, setBackendUptime] = useState<number | null>(null);
  const [backendLogs, setBackendLogs] = useState<string[]>([]);
  const [backendAction, setBackendAction] = useState(false);
  const [backendIsExternal, setBackendIsExternal] = useState(false);

  // Memory/model state (from FastAPI backend)
  const [memory, setMemory] = useState<MemoryInfo | null>(null);
  const [processes, setProcesses] = useState<ProcessInfo[]>([]);
  const [showProcesses, setShowProcesses] = useState(false);
  const [showLogs, setShowLogs] = useState(false);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [error, setError] = useState('');

  const logEndRef = useRef<HTMLDivElement>(null);

  // ── Backend status polling ──
  const fetchBackendStatus = useCallback(async () => {
    try {
      const data = await getBackendStatus();
      setBackendState(data.state);
      setBackendPid(data.pid);
      setBackendUptime(data.uptime);
      setBackendLogs(data.logs);
      setBackendIsExternal(data.isExternal ?? false);
      return data.state;
    } catch {
      setBackendState('stopped');
      setBackendIsExternal(false);
      return 'stopped';
    }
  }, []);

  // ── Memory polling ──
  const fetchMemory = useCallback(async () => {
    try {
      const data = await getMemory();
      setMemory(data);
    } catch {
      setMemory(null);
    }
  }, []);

  // ── Initial fetch on mount / tab activate ──
  useEffect(() => {
    if (!active) return;
    fetchBackendStatus();
  }, [active, fetchBackendStatus]);

  // ── Poll when backend is starting (fast: every 2s) ──
  useEffect(() => {
    if (!active || backendState !== 'starting') return;
    const interval = setInterval(fetchBackendStatus, 2000);
    return () => clearInterval(interval);
  }, [active, backendState, fetchBackendStatus]);

  // ── Poll when backend is running (normal: every 5s) ──
  useEffect(() => {
    if (!active || backendState !== 'running') return;
    fetchMemory();
    fetchBackendStatus();
    const memInterval = setInterval(fetchMemory, 5000);
    const statusInterval = setInterval(fetchBackendStatus, 10000);
    return () => {
      clearInterval(memInterval);
      clearInterval(statusInterval);
    };
  }, [active, backendState, fetchMemory, fetchBackendStatus]);

  // Auto-scroll logs
  useEffect(() => {
    if (showLogs) logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [backendLogs, showLogs]);

  // ── Process list fetch ──
  const fetchProcesses = useCallback(async () => {
    try {
      const data = await getTopProcesses();
      setProcesses(data);
    } catch {
      setProcesses([]);
    }
  }, []);

  useEffect(() => {
    if (showProcesses && backendState === 'running') fetchProcesses();
  }, [showProcesses, backendState, fetchProcesses]);

  // ── Backend start/stop handlers ──
  const handleStartBackend = async () => {
    setBackendAction(true);
    setError('');
    setShowLogs(true);
    try {
      const status = await startBackend();
      setBackendState(status.state);
      setBackendPid(status.pid);
      setBackendLogs(status.logs);
      setBackendIsExternal(status.isExternal ?? false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBackendAction(false);
    }
  };

  const handleStopBackend = async () => {
    setBackendAction(true);
    setError('');
    try {
      const status = await stopBackend();
      setBackendState(status.state);
      setBackendPid(status.pid);
      setBackendUptime(status.uptime);
      setBackendIsExternal(status.isExternal ?? false);
      setMemory(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBackendAction(false);
    }
  };

  // ── Model toggle handler ──
  const handleToggle = async (model: 'custom-voice' | 'voice-design') => {
    if (!memory || actionInProgress) return;

    const state = model === 'custom-voice'
      ? memory.custom_voice_state
      : memory.voice_design_state;

    if (state === 'loading' || state === 'unloading') return;

    setActionInProgress(model);
    setError('');
    try {
      if (state === 'loaded') {
        const result = await unloadModel(model);
        setMemory(result);
      } else {
        const result = await loadModel(model);
        setMemory(result);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      fetchMemory();
    } finally {
      setActionInProgress(null);
    }
  };

  // ── Batch operations ──
  const handleUnloadAll = async () => {
    if (!memory || actionInProgress) return;
    setError('');
    if (memory.custom_voice_state === 'loaded') {
      setActionInProgress('custom-voice');
      try { const r = await unloadModel('custom-voice'); setMemory(r); } catch { /* */ }
      setActionInProgress(null);
    }
    if (memory.voice_design_state === 'loaded') {
      setActionInProgress('voice-design');
      try { const r = await unloadModel('voice-design'); setMemory(r); } catch { /* */ }
      setActionInProgress(null);
    }
  };

  const handleLoadAll = async () => {
    if (!memory || actionInProgress) return;
    setError('');
    if (memory.custom_voice_state === 'unloaded') {
      setActionInProgress('custom-voice');
      try { const r = await loadModel('custom-voice'); setMemory(r); } catch { /* */ }
      setActionInProgress(null);
    }
    if (memory.voice_design_state === 'unloaded') {
      setActionInProgress('voice-design');
      try { const r = await loadModel('voice-design'); setMemory(r); } catch { /* */ }
      setActionInProgress(null);
    }
  };

  // ── Render ──
  const isBackendOnline = backendState === 'running' && memory !== null;

  return (
    <div className="space-y-6">
      {/* ── Backend Service Control ── */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <span className={`w-3 h-3 rounded-full shrink-0 ${backendDotColor(backendState)}`} />
            <div>
              <h3 className="text-lg font-semibold text-white">
                后端服务 / Backend Service
              </h3>
              <p className="text-xs text-gray-400">
                {backendStateLabel(backendState)}
                {backendIsExternal ? ' (外部 / External)' : ''}
                {backendUptime ? ` - ${formatUptime(backendUptime)}` : ''}
                {backendPid ? ` (PID: ${backendPid})` : ''}
              </p>
            </div>
          </div>

          {/* Start/Stop button */}
          {backendState === 'stopped' ? (
            <button
              onClick={handleStartBackend}
              disabled={backendAction}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium
                bg-green-600 hover:bg-green-500 text-white
                disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {backendAction ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> 启动中...</>
              ) : (
                <><Play className="w-4 h-4" /> 启动后端 / Start</>
              )}
            </button>
          ) : backendState === 'running' ? (
            <button
              onClick={handleStopBackend}
              disabled={backendAction}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium
                bg-red-600/80 hover:bg-red-600 text-white
                disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {backendAction ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> 停止中...</>
              ) : (
                <><Square className="w-4 h-4" /> 停止后端 / Stop</>
              )}
            </button>
          ) : (
            <button disabled className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium bg-gray-600 text-gray-300 cursor-wait">
              <Loader2 className="w-4 h-4 animate-spin" />
              {backendState === 'starting' ? '启动中...' : '停止中...'}
            </button>
          )}
        </div>

        {/* Startup hint when stopped */}
        {backendState === 'stopped' && backendLogs.length === 0 && (
          <div className="bg-gray-800 rounded-lg p-6 text-center">
            <p className="text-gray-400 text-sm mb-2">
              点击上方按钮启动后端服务
            </p>
            <p className="text-gray-500 text-xs">
              启动后将自动加载 TTS 模型（约 1-2 分钟）
            </p>
          </div>
        )}

        {/* Logs section */}
        {backendLogs.length > 0 && (
          <div className="bg-gray-800 rounded-lg overflow-hidden">
            <button
              onClick={() => setShowLogs(!showLogs)}
              className="flex items-center gap-2 w-full px-4 py-2 text-xs text-gray-400 hover:text-gray-300 border-b border-gray-700"
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>后端日志 / Backend Logs ({backendLogs.length} lines)</span>
              {showLogs ? <ChevronUp className="w-3.5 h-3.5 ml-auto" /> : <ChevronDown className="w-3.5 h-3.5 ml-auto" />}
            </button>
            {(showLogs || backendState === 'starting') && (
              <div className="p-3 max-h-48 overflow-y-auto font-mono text-xs space-y-0.5">
                {backendLogs.map((line, i) => (
                  <div key={i} className={
                    line.includes('ERROR') || line.includes('Error') ? 'text-red-400' :
                    line.includes('loaded successfully') || line.includes('Server ready') || line.includes('Uvicorn running') ? 'text-green-400' :
                    line.includes('[ctrl]') ? 'text-blue-400' :
                    'text-gray-400'
                  }>
                    {line}
                  </div>
                ))}
                <div ref={logEndRef} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Error display */}
      {error && (
        <div className="p-3 bg-red-900/30 border border-red-700 rounded-lg text-sm text-red-300">
          {error}
        </div>
      )}

      {/* ── Everything below only shows when backend is running ── */}
      {isBackendOnline && memory && (
        <>
          {/* ── Memory Overview ── */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">
                内存监控 / Memory Monitor
              </h3>
              <button
                onClick={fetchMemory}
                className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                刷新 / Refresh
              </button>
            </div>

            <div className="bg-gray-800 rounded-lg p-4">
              <MemoryBar label="进程 RSS / Process RSS" valueMb={memory.process_rss_mb} color="bg-blue-500" />
              {memory.mlx_active_mb !== null && (
                <MemoryBar label="MLX 活跃内存 / MLX Active" valueMb={memory.mlx_active_mb} color="bg-purple-500" />
              )}
              {memory.mlx_peak_mb !== null && (
                <MemoryBar label="MLX 峰值内存 / MLX Peak" valueMb={memory.mlx_peak_mb} color="bg-orange-500" />
              )}
              <div className="mt-2 pt-2 border-t border-gray-700 text-xs text-gray-500 flex justify-between">
                <span>Mac M4 Max 总内存: 128 GB</span>
                <span>VMS: {formatMb(memory.process_vms_mb)}</span>
              </div>
            </div>
          </div>

          {/* ── Model Controls ── */}
          <div>
            <h3 className="text-lg font-semibold text-white mb-4">模型管理 / Model Controls</h3>
            <div className="bg-gray-800 rounded-lg p-4">
              <ModelRow
                label="CustomVoice"
                subtitle="预设音色 / 9 Speakers (1.7B params)"
                state={memory.custom_voice_state}
                isActive={actionInProgress === 'custom-voice'}
                disabled={!!actionInProgress}
                onToggle={() => handleToggle('custom-voice')}
              />
              <ModelRow
                label="VoiceDesign"
                subtitle="声音设计 / Natural Language (1.7B params)"
                state={memory.voice_design_state}
                isActive={actionInProgress === 'voice-design'}
                disabled={!!actionInProgress}
                onToggle={() => handleToggle('voice-design')}
              />
              <div className="flex gap-3 mt-4 pt-3 border-t border-gray-700">
                <button
                  onClick={handleUnloadAll}
                  disabled={(memory.custom_voice_state === 'unloaded' && memory.voice_design_state === 'unloaded') || !!actionInProgress}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm bg-red-600/20 text-red-400 hover:bg-red-600/30 border border-red-600/30 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  <PowerOff className="w-4 h-4" /> 全部卸载 / Unload All
                </button>
                <button
                  onClick={handleLoadAll}
                  disabled={(memory.custom_voice_state === 'loaded' && memory.voice_design_state === 'loaded') || !!actionInProgress}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-sm bg-green-600/20 text-green-400 hover:bg-green-600/30 border border-green-600/30 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  <Power className="w-4 h-4" /> 全部加载 / Load All
                </button>
              </div>
            </div>
          </div>

          {/* ── Top Processes ── */}
          <div>
            <button
              onClick={() => setShowProcesses(!showProcesses)}
              className="flex items-center gap-2 text-lg font-semibold text-white hover:text-gray-300 transition-colors w-full"
            >
              <span>系统进程 / Top Processes</span>
              {showProcesses ? <ChevronUp className="w-5 h-5 text-gray-400" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
            </button>
            {showProcesses && (
              <div className="mt-3 bg-gray-800 rounded-lg p-4">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs text-gray-500">按内存使用排序，显示前 15 个进程</p>
                  <button onClick={fetchProcesses} className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition-colors">
                    <RefreshCw className="w-3.5 h-3.5" /> 刷新
                  </button>
                </div>
                {processes.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-gray-500 border-b border-gray-700">
                          <th className="text-left py-2 pr-4">进程 / Process</th>
                          <th className="text-right py-2 px-4">PID</th>
                          <th className="text-right py-2 pl-4">RSS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {processes.map((p) => (
                          <tr key={p.pid} className="border-b border-gray-700/50 hover:bg-gray-700/30">
                            <td className="py-2 pr-4 text-gray-300 truncate max-w-[200px]">{p.name}</td>
                            <td className="text-right py-2 px-4 text-gray-500 font-mono">{p.pid}</td>
                            <td className="text-right py-2 pl-4 text-gray-300 font-mono whitespace-nowrap">{formatMb(p.rss_mb)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-center text-gray-500 py-4 text-sm">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2" /> 加载中...
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ── ModelRow sub-component ──

function ModelRow({ label, subtitle, state, isActive, disabled, onToggle }: {
  label: string;
  subtitle: string;
  state: ModelState;
  isActive: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const isLoaded = state === 'loaded';
  const isTransitioning = state === 'loading' || state === 'unloading';

  return (
    <div className="flex items-center justify-between py-3 border-b border-gray-700 last:border-0">
      <div className="flex items-center gap-3">
        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${stateDotColor(state)}`} />
        <div>
          <p className="text-sm font-medium text-white">{label}</p>
          <p className="text-xs text-gray-500">{subtitle}</p>
          <p className={`text-xs mt-0.5 ${isLoaded ? 'text-green-400' : 'text-gray-400'}`}>
            {stateLabel(state)}
          </p>
        </div>
      </div>
      <button
        onClick={onToggle}
        disabled={disabled || isTransitioning}
        className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
          isActive || isTransitioning
            ? 'bg-gray-600 text-gray-300 cursor-wait'
            : isLoaded
              ? 'bg-red-600/80 hover:bg-red-600 text-white'
              : 'bg-green-600/80 hover:bg-green-600 text-white'
        } disabled:opacity-40 disabled:cursor-not-allowed`}
      >
        {isActive || isTransitioning ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            {state === 'loading' || (isActive && !isLoaded) ? '加载中...' : '卸载中...'}
          </>
        ) : isLoaded ? (
          <><PowerOff className="w-4 h-4" /> 卸载 / Unload</>
        ) : (
          <><Power className="w-4 h-4" /> 加载 / Load</>
        )}
      </button>
    </div>
  );
}
