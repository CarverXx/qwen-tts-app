/**
 * Vite 自定义插件：后端进程管理
 *
 * 提供 /ctrl/status, /ctrl/start, /ctrl/stop 端点
 * 通过 child_process.spawn 管理 uvicorn 后端进程
 * 支持自动检测外部启动的后端进程（避免端口冲突）
 */

import { spawn, execSync, type ChildProcess } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import type { Plugin, ViteDevServer } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface BackendState {
  state: 'stopped' | 'starting' | 'running' | 'stopping';
  pid: number | null;
  startedAt: number | null;
  logs: string[];
  isExternal: boolean;
}

const MAX_LOG_LINES = 100;
const BACKEND_PORT = 8000;
const HEALTH_URL = `http://localhost:${BACKEND_PORT}/api/health`;
const PROBE_TIMEOUT_MS = 2000;

export default function backendPlugin(): Plugin {
  let backendProcess: ChildProcess | null = null;
  const backend: BackendState = {
    state: 'stopped',
    pid: null,
    startedAt: null,
    logs: [],
    isExternal: false,
  };

  // Project root = one level up from frontend/
  const projectRoot = path.resolve(__dirname, '..');

  function appendLog(line: string) {
    backend.logs.push(line);
    if (backend.logs.length > MAX_LOG_LINES) {
      backend.logs = backend.logs.slice(-MAX_LOG_LINES);
    }
  }

  // ── Health probe: check if backend is already running ──

  async function probeBackendHealth(): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
      const res = await fetch(HEALTH_URL, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) {
        const data = await res.json();
        return data.status === 'ok';
      }
      return false;
    } catch {
      return false;
    }
  }

  // ── Sync in-memory state with actual backend status ──

  async function syncState(): Promise<void> {
    // Case 1: We think it's stopped, but backend may be running externally
    if (backend.state === 'stopped' && !backendProcess) {
      const alive = await probeBackendHealth();
      if (alive) {
        backend.state = 'running';
        backend.pid = null;
        backend.startedAt = Date.now();
        backend.isExternal = true;
        appendLog('[ctrl] Detected externally started backend');
      }
    }
    // Case 2: We attached to an external backend — verify it's still alive
    else if (backend.state === 'running' && backend.isExternal) {
      const alive = await probeBackendHealth();
      if (!alive) {
        backend.state = 'stopped';
        backend.pid = null;
        backend.startedAt = null;
        backend.isExternal = false;
        appendLog('[ctrl] External backend is no longer reachable');
      }
    }
  }

  // ── Get status (with sync) ──

  async function getStatus() {
    await syncState();
    return {
      state: backend.state,
      pid: backend.pid,
      uptime: backend.startedAt ? Math.floor((Date.now() - backend.startedAt) / 1000) : null,
      logs: backend.logs,
      isExternal: backend.isExternal,
    };
  }

  // ── Start backend ──

  async function startBackend(): Promise<BackendState> {
    if (backend.state !== 'stopped') {
      return backend;
    }

    // Probe first: is backend already running externally?
    const alreadyRunning = await probeBackendHealth();
    if (alreadyRunning) {
      backend.state = 'running';
      backend.pid = null;
      backend.startedAt = Date.now();
      backend.isExternal = true;
      appendLog('[ctrl] Backend already running externally, attaching...');
      return backend;
    }

    // Not running — spawn a new process
    backend.state = 'starting';
    backend.isExternal = false;
    backend.logs = [];
    appendLog('[ctrl] Starting backend...');

    const pythonPath = path.join(projectRoot, '.venv', 'bin', 'python');

    const child = spawn(pythonPath, ['-m', 'uvicorn', 'backend.main:app', '--host', '0.0.0.0', '--port', String(BACKEND_PORT)], {
      cwd: projectRoot,
      env: {
        ...process.env,
        PYTORCH_ENABLE_MPS_FALLBACK: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    backendProcess = child;
    backend.pid = child.pid ?? null;

    const onData = (data: Buffer) => {
      const lines = data.toString().split('\n').filter(Boolean);
      for (const line of lines) {
        appendLog(line);
        // Detect when server is ready
        if (line.includes('Server ready') || line.includes('Application startup complete') || line.includes('Uvicorn running')) {
          backend.state = 'running';
          backend.startedAt = Date.now();
        }
      }
    };

    child.stdout?.on('data', onData);
    child.stderr?.on('data', onData);

    child.on('error', (err) => {
      appendLog(`[ctrl] Process error: ${err.message}`);
      backend.state = 'stopped';
      backend.pid = null;
      backend.startedAt = null;
      backend.isExternal = false;
      backendProcess = null;
    });

    child.on('exit', (code, signal) => {
      appendLog(`[ctrl] Process exited (code=${code}, signal=${signal})`);
      backend.state = 'stopped';
      backend.pid = null;
      backend.startedAt = null;
      backend.isExternal = false;
      backendProcess = null;
    });

    return backend;
  }

  // ── Stop backend ──

  async function stopBackend(): Promise<BackendState> {
    if (backend.state === 'stopped' || backend.state === 'stopping') {
      return backend;
    }

    backend.state = 'stopping';
    appendLog('[ctrl] Stopping backend...');

    // Case: External backend (not spawned by us)
    if (backend.isExternal || !backendProcess) {
      try {
        // Use -sTCP:LISTEN to only match the server process, not clients (like Vite proxy)
        const pidStr = execSync(`lsof -t -i:${BACKEND_PORT} -sTCP:LISTEN`, { encoding: 'utf-8' }).trim();
        if (pidStr) {
          const pids = pidStr.split('\n').map(Number).filter(Boolean);
          for (const pid of pids) {
            try {
              process.kill(pid, 'SIGTERM');
              appendLog(`[ctrl] Sent SIGTERM to external PID ${pid}`);
            } catch { /* ignore — process may have already exited */ }
          }
        }
      } catch {
        appendLog('[ctrl] Could not find external backend process via lsof');
      }

      // Wait briefly, then check if it actually stopped
      await new Promise(r => setTimeout(r, 3000));
      const stillAlive = await probeBackendHealth();
      if (stillAlive) {
        appendLog('[ctrl] External backend still running after SIGTERM. Please stop it manually.');
      } else {
        appendLog('[ctrl] External backend stopped.');
      }

      backend.state = 'stopped';
      backend.pid = null;
      backend.startedAt = null;
      backend.isExternal = false;
      backendProcess = null;
      return backend;
    }

    // Case: Managed process (spawned by us)
    const child = backendProcess;

    return new Promise((resolve) => {
      // Set a timeout in case SIGTERM doesn't work
      const forceKillTimer = setTimeout(() => {
        try {
          child.kill('SIGKILL');
          appendLog('[ctrl] Force killed backend (SIGKILL)');
        } catch { /* ignore */ }
      }, 5000);

      child.on('exit', () => {
        clearTimeout(forceKillTimer);
        resolve(backend);
      });

      try {
        child.kill('SIGTERM');
      } catch {
        clearTimeout(forceKillTimer);
        backend.state = 'stopped';
        backend.pid = null;
        backend.startedAt = null;
        backend.isExternal = false;
        backendProcess = null;
        resolve(backend);
      }
    });
  }

  return {
    name: 'backend-control',
    configureServer(server: ViteDevServer) {
      // Add middleware before Vite's own middleware
      server.middlewares.use(async (req, res, next) => {
        // Only handle /ctrl/* routes
        if (!req.url?.startsWith('/ctrl/')) {
          next();
          return;
        }

        res.setHeader('Content-Type', 'application/json');

        try {
          if (req.url === '/ctrl/status' && req.method === 'GET') {
            const status = await getStatus();
            res.end(JSON.stringify(status));
          } else if (req.url === '/ctrl/start' && req.method === 'POST') {
            await startBackend();
            const status = await getStatus();
            res.end(JSON.stringify(status));
          } else if (req.url === '/ctrl/stop' && req.method === 'POST') {
            await stopBackend();
            const status = await getStatus();
            res.end(JSON.stringify(status));
          } else {
            res.statusCode = 404;
            res.end(JSON.stringify({ error: 'Not found' }));
          }
        } catch (err) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: String(err) }));
        }
      });

      // Kill backend when Vite dev server closes (only managed processes)
      const originalClose = server.close.bind(server);
      server.close = async () => {
        if (backendProcess && !backend.isExternal) {
          console.log('[backend-control] Vite closing, killing managed backend process...');
          try {
            backendProcess.kill('SIGTERM');
          } catch { /* ignore */ }
        }
        return originalClose();
      };
    },
  };
}
