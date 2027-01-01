import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const npmCmd = isWin ? process.env.ComSpec || 'cmd.exe' : 'npm';
const BACKEND_HEALTH_URL = 'http://127.0.0.1:3000/health';

function makeArgs(workspace) {
  return isWin
    ? ['/d', '/s', '/c', `npm run dev --workspace=${workspace}`]
    : ['run', 'dev', `--workspace=${workspace}`];
}

const children = [];
let shuttingDown = false;

function stopAll(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  for (const child of children) {
    if (!child.pid || child.exitCode !== null) continue;
    if (isWin) {
      spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
      });
    } else {
      child.kill('SIGTERM');
    }
  }

  setTimeout(() => process.exit(exitCode), 300);
}

function pipeWithPrefix(stream, prefix, target) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      target.write(`${prefix} ${line}\n`);
    }
  });
  stream.on('end', () => {
    if (buffer.length > 0) {
      target.write(`${prefix} ${buffer}\n`);
    }
  });
}

function startService(name, workspace) {
  const child = spawn(npmCmd, makeArgs(workspace), {
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });

  pipeWithPrefix(child.stdout, `[${name}]`, process.stdout);
  pipeWithPrefix(child.stderr, `[${name}]`, process.stderr);

  child.on('exit', (code) => {
    if (!shuttingDown && code && code !== 0) {
      process.stderr.write(`[${name}] arrêté avec le code ${code}\n`);
      stopAll(code);
    }
  });

  child.on('error', (err) => {
    process.stderr.write(`[${name}] erreur de démarrage : ${err.message}\n`);
    stopAll(1);
  });

  children.push(child);
  return child;
}

async function waitForBackend(timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (!shuttingDown && Date.now() < deadline) {
    try {
      const res = await fetch(BACKEND_HEALTH_URL);
      if (res.ok) return true;
    } catch {
      // Backend encore en cours de démarrage
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

async function main() {
  startService('backend', 'backend');

  const ready = await waitForBackend();
  if (!shuttingDown) {
    if (!ready) {
      process.stderr.write(
        '[dev] Le backend met plus de temps que prévu à répondre sur /health, démarrage du frontend…\n'
      );
    }
    startService('frontend', 'frontend');
  }
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

main();
