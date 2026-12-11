import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { setTimeout as pause } from 'node:timers/promises';

const [installedBinary, origin, output, installerSha256] = process.argv.slice(2);
const enrollmentCode = process.env.LUMAWB_BETA6_PACKAGE_TEST_CODE;
delete process.env.LUMAWB_BETA6_PACKAGE_TEST_CODE;
assert(installedBinary && output && /^[a-f0-9]{64}$/.test(installerSha256), 'Pass installed application and verified installer metadata');
assert.equal(new URL(origin).origin, 'https://lumawb-remote-log-staging.openclaude-web.workers.dev');
if (enrollmentCode) assert(/^[A-Za-z0-9_-]{43}$/.test(enrollmentCode), 'Expected a fresh test enrollment code');
const betaFeed = 'https://vgabby.github.io/lumawb-desktop-releases/beta/latest.json';
const packaged = await readFile(installedBinary);
assert(packaged.includes(betaFeed), 'Installed Beta 6 must contain the beta feed address');
assert(packaged.includes(origin), 'Installed Beta 6 must contain the approved collector origin');
const syntheticImage = await readFile(new URL('./beta6-fixtures/synthetic.jpg', import.meta.url));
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
    needsCode: !find('remote-logging-enrollment').classList.contains('hidden'),
    reference: find('remote-logging-reference').textContent,
    status: status.remoteLogging,
  };
});
const openSettings = () => evaluate(() => document.querySelector('[data-view="settings"]').click());
let apiPort;
async function startApi() {
  await evaluate(() => document.querySelector('[data-view="overview"]').click());
  await waitFor(() => evaluate(() => !document.getElementById('start-api').disabled));
  await evaluate(() => document.getElementById('start-api').click());
  await waitFor(async () => {
    try {
      const response = await fetch(`http://127.0.0.1:${apiPort}/status`, { signal: AbortSignal.timeout(1000) });
      return response.ok && (await response.json()).running;
    }
    catch { return false; }
  });
}

async function apiRequest(route) {
  const requestedAt = new Date().toISOString();
  const data = new FormData();
  data.set('file', new Blob([syntheticImage], { type: 'image/jpeg' }), 'synthetic.jpg');
  const response = await fetch(`http://127.0.0.1:${apiPort}${route}`, { method: 'POST', body: data, signal: AbortSignal.timeout(90000) });
  if (response.status !== 200) {
    console.error(`Local ${route} returned HTTP ${response.status}.`);
    throw new Error('Unexpected local API status');
  }
  await response.arrayBuffer();
  return { route, http_status: response.status, requested_at: requestedAt };
}

async function verifyUpload(route, previousAck) {
  const event = await apiRequest(route);
  const acknowledged = await waitFor(async () => {
    const state = (await screen()).status;
    return state.pendingCount === 0 && state.lastSuccessfulUpload && state.lastSuccessfulUpload !== previousAck
      && state.lastSuccessfulUpload >= event.requested_at && state;
  }, 45000);
  return { ...event, pending_after_ack: acknowledged.pendingCount, acknowledged_at: acknowledged.lastSuccessfulUpload };
}

try {
  const first = await openInstalledApp();
  await waitFor(async () => {
    try { return (await screen()).status.ready; } catch { return false; }
  });
  await openSettings();
  const initial = await screen();
  assert.match(initial.version, /0\.3\.0-beta\.6/);
  assert(initial.status.configured && !initial.checked && !initial.reference && initial.needsCode);
  assert.equal(initial.status.pendingCount, 0);
  const proof = { installer_sha256: installerSha256, version: initial.version, clean_launch: true, default_sharing_off: true, collector_configured: true, beta_feed: betaFeed };
  if (enrollmentCode) {
    apiPort = await unusedPort();
    stage = 'saving loopback test settings';
    await evaluate(port => {
      const setField = (id, value) => {
        const field = document.getElementById(id);
        field.value = value;
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
      };
      setField('port', String(port));
      setField('missing-renderer-mode', 'settings');
      document.getElementById('save-settings').click();
    }, apiPort);
    await waitFor(() => evaluate(async port => {
      const saved = await window.__TAURI_INTERNALS__.invoke('get_settings');
      return saved.port === port && saved.missingRendererMode === 'settings';
    }, apiPort));
    stage = 'starting the loopback API before enrollment';
    await startApi();
    stage = 'processing a prediction before enrollment';
    await apiRequest('/predict');
    assert.equal((await screen()).status.pendingCount, 0);
    await openSettings();
    stage = 'enrolling through Settings';
    await evaluate(code => {
      const field = document.getElementById('remote-logging-code');
      field.value = code;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('remote-logging-enrollment').requestSubmit();
    }, enrollmentCode);
    const enrolled = await waitFor(async () => {
      const value = await screen();
      return value.checked && value.reference && value.reference === value.status.installationId && !value.needsCode && value;
    });
    proof.installation_id = enrolled.reference;
    await writeFile(output, `${JSON.stringify(proof, null, 2)}\n`);
    stage = 'uploading a prediction from the installed application';
    const firstEvent = await verifyUpload('/predict', null);
    await closeApp(first);
    stage = 'relaunching the installed application';
    const second = await openInstalledApp();
    assert.notEqual(first.pid, second.pid);
    const reopened = await waitFor(async () => {
      const value = await screen();
      return value.checked && value.reference === proof.installation_id && !value.needsCode && value;
    });
    proof.restart_reused_enrollment = true;
    stage = 'starting API after restart';
    await startApi();
    stage = 'awaiting the acknowledged API start record before the second request';
    const startupAck = await waitFor(async () => {
      const state = (await screen()).status;
      return state.pendingCount === 0 && state.lastSuccessfulUpload > reopened.status.lastSuccessfulUpload
        && state.lastSuccessfulUpload;
    }, 45000);
    stage = 'uploading a second request from the restarted application';
    proof.events = [firstEvent, await verifyUpload('/process', startupAck)];
    stage = 'checking one-time code replay';
    const replay = await fetch(`${origin}/v1/installations/enroll`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: enrollmentCode }),
    });
    assert.equal(replay.status, 400);
    assert.equal((await replay.json()).error, 'invalid_enrollment_code');
    proof.replay_status = replay.status;
    await closeApp(second);
  } else {
    await closeApp(first);
  }
  await writeFile(output, `${JSON.stringify(proof, null, 2)}\n`);
} catch {
  console.error(`Windows installed app verification failed during ${stage}.`);
  process.exitCode = 1;
} finally {
  for (const child of children) await closeApp(child);
}
