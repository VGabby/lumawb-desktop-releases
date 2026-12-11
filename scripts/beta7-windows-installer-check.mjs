import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { setTimeout as pause } from 'node:timers/promises';

const [installedBinary, origin, output, installerSha256] = process.argv.slice(2);
assert(installedBinary && output && /^[a-f0-9]{64}$/.test(installerSha256), 'Pass installed application and verified installer metadata');
assert.equal(new URL(origin).origin, 'https://lumawb-remote-log-staging.openclaude-web.workers.dev');
const betaFeed = 'https://vgabby.github.io/lumawb-desktop-releases/beta/latest.json';
const packaged = await readFile(installedBinary);
assert(packaged.includes(betaFeed), 'Installed Beta 7 must contain the beta feed address');
assert(packaged.includes(origin), 'Installed Beta 7 must contain the approved collector origin');
const children = new Set();
let socket;
let debugPort;
let stage = 'launch';

async function unusedPort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  await new Promise(resolve => server.close(resolve));
  return port;
}

async function waitFor(read, timeout = 30000) {
  const deadline = Date.now() + timeout;
  do {
    const result = await read();
    if (result) return result;
    await pause(250);
  } while (Date.now() < deadline);
  throw new Error(`Timeout during ${stage}`);
}

async function openInstalledApp() {
  debugPort = await unusedPort();
  const child = spawn(installedBinary, [], {
    stdio: 'ignore', windowsHide: false,
    env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-address=127.0.0.1 --remote-debugging-port=${debugPort}` },
  });
  children.add(child);
  child.once('exit', () => children.delete(child));
  const debuggerUrl = await waitFor(async () => {
    try {
      const tabs = await fetch(`http://127.0.0.1:${debugPort}/json/list`, { signal: AbortSignal.timeout(2000) }).then(response => response.json());
      return tabs.find(tab => tab.type === 'page' && /^https?:\/\/tauri\.localhost\/?$/.test(tab.url))?.webSocketDebuggerUrl;
    } catch { return null; }
  });
  const ws = new URL(debuggerUrl);
  assert(['localhost', '127.0.0.1'].includes(ws.hostname) && Number(ws.port) === debugPort && ws.protocol === 'ws:');
  socket = new WebSocket(ws.href);
  await once(socket, 'open');
  return child;
}

let messageId = 0;
async function evaluate(operation, payload) {
  const id = ++messageId;
  const current = socket;
  const expression = `(${operation})(${JSON.stringify(payload ?? null)})`;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      current.removeEventListener('message', receive);
      reject(new Error(`WebView timed out during ${stage}`));
    }, 10000);
    function receive(message) {
      const reply = JSON.parse(message.data);
      if (reply.id !== id) return;
      current.removeEventListener('message', receive);
      clearTimeout(timeout);
      if (reply.error || reply.result?.exceptionDetails) {
        reject(new Error(`The installed app could not complete ${stage}`));
      } else resolve(reply.result.result.value);
    }
    current.addEventListener('message', receive);
    current.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }));
  });
}

async function closeApp(child) {
  socket?.close();
  if (!children.has(child)) return;
  const exit = once(child, 'exit');
  child.kill();
  await exit;
}

const screen = () => evaluate(async () => {
  const status = await window.__TAURI_INTERNALS__.invoke('get_status');
  const find = id => document.getElementById(id);
  return {
    version: find('app-version').textContent, api: status.state,
    checked: find('remote-logging-enabled').checked,
    heartbeatOff: !find('heartbeat-enabled').checked && status.remoteLogging.heartbeatEnabled === false,
    needsCode: !find('remote-logging-enrollment').classList.contains('hidden'),
    reference: find('remote-logging-reference').textContent,
    status: status.remoteLogging,
  };
});
try {
  const first = await openInstalledApp();
  await waitFor(async () => {
    try { return (await screen()).status.ready; } catch { return false; }
  });
  await evaluate(() => document.querySelector('[data-view="settings"]').click());
  const initial = await screen();
  assert.match(initial.version, /0\.3\.0-beta\.7/);
  assert(initial.status.configured && !initial.checked && !initial.reference && initial.needsCode);
  assert.equal(initial.status.pendingCount, 0);
  assert(initial.heartbeatOff);
  const proof = { installer_sha256: installerSha256, version: initial.version, clean_launch: true, default_sharing_off: true, default_heartbeat_off: true, collector_configured: true, beta_feed: betaFeed };
  await closeApp(first);
  await writeFile(output, `${JSON.stringify(proof, null, 2)}\n`);
} catch {
  console.error(`Windows installed app verification failed during ${stage}.`);
  process.exitCode = 1;
} finally {
  for (const child of children) await closeApp(child);
}
