import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '../..');

export interface TempDatabase {
  dir: string;
  dbPath: string;
  databaseUrl: string;
  cleanup: () => void;
}

export interface RunningServer {
  baseUrl: string;
  port: number;
  stop: () => Promise<void>;
}

export function createTempDatabase(prefix = 'notificacoes-test-'): TempDatabase {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const dbPath = path.join(dir, 'test.db');
  const databaseUrl = `file:${dbPath}`;

  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    cwd: PROJECT_ROOT,
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: 'pipe',
    shell: process.platform === 'win32',
  });

  return {
    dir,
    dbPath,
    databaseUrl,
    cleanup: () => {
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close(() => reject(new Error('Não foi possível obter porta livre')));
        return;
      }
      const { port } = address;
      server.close(() => resolve(port));
    });
  });
}

async function waitForReady(baseUrl: string, child: ChildProcess, stderrChunks: string[], timeoutMs = 15_000): Promise<void> {
  const startedAt = Date.now();
  let exited = false;
  let exitCode: number | null = null;

  const onExit = (code: number | null) => {
    exited = true;
    exitCode = code;
  };
  child.once('exit', onExit);

  try {
    while (Date.now() - startedAt < timeoutMs) {
      if (exited) {
        throw new Error(`Servidor encerrou antes de ficar pronto (code=${exitCode}).\n${stderrChunks.join('')}`);
      }
      try {
        const res = await fetch(`${baseUrl}/contacts`);
        if (res.ok) return;
      } catch {
        // servidor ainda subindo
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`Timeout aguardando servidor em ${baseUrl}.\n${stderrChunks.join('')}`);
  } finally {
    child.off('exit', onExit);
  }
}

export async function startServer(options: {
  databaseUrl: string;
  smsFailureRate: number;
  /** Variáveis extras (ex.: STORAGE_MODE, CHANNELS) aplicadas por último. */
  env?: Record<string, string>;
}): Promise<RunningServer> {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const stderrChunks: string[] = [];

  const child = spawn('npx', ['tsx', 'src/index.ts'], {
    cwd: PROJECT_ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      DATABASE_URL: options.databaseUrl,
      SMS_FAILURE_RATE: String(options.smsFailureRate),
      ...options.env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
    shell: process.platform === 'win32',
  });

  child.stderr?.on('data', (chunk) => stderrChunks.push(String(chunk)));

  const stop = async () => {
    if (child.exitCode !== null || child.killed) return;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        try {
          if (process.platform !== 'win32' && child.pid) {
            process.kill(-child.pid, 'SIGKILL');
          } else {
            child.kill('SIGKILL');
          }
        } catch {
          // processo já encerrado
        }
        resolve();
      }, 3_000);

      child.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });

      try {
        if (process.platform !== 'win32' && child.pid) {
          process.kill(-child.pid, 'SIGTERM');
        } else {
          child.kill('SIGTERM');
        }
      } catch {
        clearTimeout(timer);
        resolve();
      }
    });
  };

  try {
    await waitForReady(baseUrl, child, stderrChunks);
  } catch (err) {
    await stop();
    throw err;
  }

  return { baseUrl, port, stop };
}