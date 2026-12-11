import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as pause } from 'node:timers/promises';
import { promisify } from 'node:util';

const [installedBinary, origin, output, installerSha256] = process.argv.slice(2);
const enrollmentCode = process.env.LUMAWB_BETA7_PACKAGE_TEST_CODE;
const upgradeTest = process.env.LUMAWB_BETA7_UPGRADE_CHECK === 'true';
const retryAlerts = process.env.LUMAWB_BETA7_RETRY_ALERTS === 'true';
delete process.env.LUMAWB_BETA7_PACKAGE_TEST_CODE;
if (enrollmentCode) assert(/^[A-Za-z0-9_-]{43}$/.test(enrollmentCode), 'Expected a fresh test code');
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
  await connectApp();
  return child;
}

async function connectApp() {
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
const openSettings = () => evaluate(() => document.querySelector('[data-view="settings"]').click());
const nativeStatus = () => evaluate(() => window.__TAURI_INTERNALS__.invoke('get_status'));
const controlApi = async command => {
  await evaluate(command => {
    document.querySelector('[data-view="overview"]').click();
    document.getElementById(command).click();
  }, command);
  const expected = command === 'start-api' ? 'running' : 'stopped';
  await waitFor(async () => (await nativeStatus()).state === expected);
};
async function requestAt(port, route) {
  const syntheticImage = await readFile(new URL('./beta7-fixtures/synthetic.jpg', import.meta.url));
  const data = new FormData();
  data.set('file', new Blob([syntheticImage], { type: 'image/jpeg' }), 'synthetic.jpg');
  return fetch(`http://127.0.0.1:${port}${route}`, {
    method: 'POST', body: data, signal: AbortSignal.timeout(75_000),
  });
}

async function deliberateTimeout(port, token) {
  const worker = new WebSocket(`ws://127.0.0.1:${port}/worker/v1/connect`);
  let welcome;
  let attempt;
  const send = message => worker.send(JSON.stringify(message));
  worker.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.type === 'ping') send({ type: 'pong' });
    if (message.type === 'welcome') welcome = message;
    if (message.type === 'start') attempt = message.attemptId;
  });
  try {
    await once(worker, 'open');
    send({ type: 'hello', workerToken: token });
    await waitFor(() => welcome);
    send({ type: 'ready' });
    await waitFor(async () => (await nativeStatus()).photoshopPool.ready === 1);
    const rendering = requestAt(port, '/process');
    // Observe a rejection even if the fixture never receives an assignment.
    rendering.catch(() => {});
    const assignment = await waitFor(() => attempt);
    const input = await fetch(`http://127.0.0.1:${port}/worker/v1/attempts/${assignment}/input`, {
      headers: { authorization: `Bearer ${token}`, 'x-worker-session': welcome.sessionId },
      signal: AbortSignal.timeout(10_000),
    });
    assert.equal(input.status, 200);
    await input.arrayBuffer();
    // Keep replying to the broker's pings. Deliberately omit the result upload.
    const result = await rendering;
    assert.equal(result.status, 504);
    assert.equal((await result.json()).code, 'pool_timeout');
    return result.status;
  } finally { worker.close(); }
}

async function exerciseHeartbeat(first, proof) {
  const port = await unusedPort();
  const token = randomBytes(32).toString('hex');
  stage = 'configuring the exact installed package for a loopback-only worker test';
  await evaluate(async ({port, token}) => {
    const invoke = (name, args) => window.__TAURI_INTERNALS__.invoke(name, args);
    const settings = await invoke('get_settings');
    settings.listenScope = 'local';
    settings.port = port;
    settings.photoshopPool.process = true;
    settings.photoshopPool.workerAccess = 'local';
    settings.photoshopPool.workerV1Ids = ['fixture'];
    settings.photoshopPool.workers = { fixture: token };
    await invoke('save_settings', { settings });
  }, {port, token});
  // Restart once to load the test port and loopback pool into the frontend.
  await closeApp(first);
  const active = await openInstalledApp();
  await waitFor(async () => {
    try { return (await screen()).status.ready; } catch { return false; }
  });
  await openSettings();
  stage = 'enrolling the installed app through Settings';
  await evaluate(code => {
    const input = document.getElementById('remote-logging-code');
    input.value = code;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('remote-logging-enrollment').requestSubmit();
  }, enrollmentCode);
  const enrolled = await waitFor(async () => {
    const s = await screen(); return s.checked && s.reference && s;
  });
  proof.installation_id = enrolled.reference;
  await writeFile(output, `${JSON.stringify(proof, null, 2)}\n`);
  stage = 'warming the API and enabling heartbeat';
  await controlApi('start-api');
  const warm = await requestAt(port, '/predict');
  assert.equal(warm.status, 200);
  await warm.arrayBuffer();
  await openSettings();
  await evaluate(() => document.getElementById('heartbeat-enabled').click());
  const firstHeartbeat = await waitFor(async () => (await screen()).status.lastHeartbeat, 45_000);
  proof.first_heartbeat = firstHeartbeat;
  stage = 'keeping the desktop open for three stopped-API heartbeats';
  await controlApi('stop-api');
  let last = firstHeartbeat;
  proof.stopped_heartbeats = [];
  for (let i = 0; i < 3; i++) {
    const value = await waitFor(async () => {
      const state = (await screen()).status;
      return state.lastHeartbeat > last && state.lastHeartbeat;
    }, 80_000);
    proof.stopped_heartbeats.push(value);
    last = value;
  }
  stage = 'restarting the API and recovering heartbeat health';
  await controlApi('start-api');
  proof.api_recovery_heartbeat = await waitFor(async () => {
    const state = (await screen()).status;
    return state.lastHeartbeat > last && state.lastHeartbeat;
  }, 80_000);
  const warmingAgainAt = new Date().toISOString();
  const warmed = await requestAt(port, '/predict');
  assert.equal(warmed.status, 200);
  await warmed.arrayBuffer();
  const previousUpload = await waitFor(async () => {
    const state = (await screen()).status;
    return state.pendingCount === 0 && state.lastSuccessfulUpload >= warmingAgainAt && state.lastSuccessfulUpload;
  }, 75000);
  stage = 'forcing a worker timeout through the installed app';
  proof.worker_timeout_status = await deliberateTimeout(port, token);
  proof.timeout_upload_ack = await waitFor(async () => {
    const state = (await screen()).status;
    return state.pendingCount === 0 && state.lastSuccessfulUpload > previousUpload && state.lastSuccessfulUpload;
  }, 60_000);
  proof.final_heartbeat_before_quit = (await screen()).status.lastHeartbeat;
  if (retryAlerts) {
    await writeFile(output, `${JSON.stringify(proof, null, 2)}\n`);
    stage = 'allowing the collector to deliver both alerts before disarming';
    await pause(125_000);
    await disarmHeartbeat(proof);
    await closeApp(active);
    return;
  }
  await closeApp(active);
  proof.quit_at = new Date().toISOString();
  await writeFile(output, `${JSON.stringify(proof, null, 2)}\n`);
  stage = 'keeping Desktop closed for the collector missing-client deadline';
  await pause(305_000);
  stage = 'verifying enrollment and heartbeat after full Desktop restart';
  const resumed = await openInstalledApp();
  await waitFor(async () => {
    try { return (await screen()).status.ready; } catch { return false; }
  });
  await openSettings();
  const ready = await waitFor(async () => {
    const s = await screen(); return s.reference === proof.installation_id && s.status.heartbeatEnabled && s.status.lastHeartbeat && s;
  }, 55_000);
  proof.restarted_heartbeat = ready.status.lastHeartbeat;
  await disarmHeartbeat(proof);
  await closeApp(resumed);
}

async function disarmHeartbeat(proof) {
  stage = 'disarming monitoring before the test process exits';
  await evaluate(() => document.getElementById('heartbeat-enabled').click());
  const queue = join(process.env.APPDATA, 'io.vietserve.lumawb.desktop', 'remote-logging.sqlite3');
  await waitFor(() => {
    const db = new DatabaseSync(queue, { readOnly: true });
    try { return db.prepare('SELECT mode FROM heartbeat_preference WHERE id=1').get().mode === 0; }
    finally { db.close(); }
  }, 90_000);
  proof.remote_disarm_acknowledged = true;
}

async function exercisePublishedUpgrade(first) {
  assert(enrollmentCode, 'An isolated Beta 6 enrollment is required');
  const port = await unusedPort();
  stage = 'recording the Beta 6 settings and enrollment';
  const readUpgradeState = () => evaluate(async () => {
    const invoke = name => window.__TAURI_INTERNALS__.invoke(name);
    const [status, settings] = await Promise.all([invoke('get_status'), invoke('get_settings')]);
    return { version: document.getElementById('app-version').textContent, remote: status.remoteLogging, port: settings.port };
  });
  assert.match((await readUpgradeState()).version, /0\.3\.0-beta\.6/);
  await evaluate(({code, port}) => {
    const field = document.getElementById('port');
    field.value = String(port);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('save-settings').click();
    document.getElementById('remote-logging-code').value = code;
    document.getElementById('remote-logging-enrollment').requestSubmit();
  }, {code: enrollmentCode, port});
  const prior = await waitFor(async () => {
    const state = await readUpgradeState();
    return state.remote.enabled && state.remote.installationId && state.port === port && state;
  });
  const proof = {
    installer_sha256: installerSha256,
    previous: '0.3.0-beta.6',
    installation_id: prior.remote.installationId,
    beta_feed: betaFeed,
  };
  await writeFile(output, JSON.stringify(proof, null, 2));
  stage = 'checking the live beta feed from Settings';
  await evaluate(() => {
    document.querySelector('#update-section > summary').click();
    document.getElementById('check-updates').click();
  });
  await waitFor(() => evaluate(() => {
    const button = document.getElementById('install-update');
    return /\b0\.3\.0-beta\.7\b/.test(document.getElementById('update-title').textContent) &&
      !button.disabled && !button.classList.contains('hidden');
  }), 45000);
  proof.offered = '0.3.0-beta.7';
  await writeFile(output, JSON.stringify(proof, null, 2));
  stage = 'installing the signed update and waiting for the Beta 6 process to exit';
  await evaluate(() => { document.getElementById('install-update').click(); });
  await waitFor(() => !children.has(first), 150_000);
  socket.close();

  stage = 'observing an automatic restart by the installer';
  const run = promisify(execFile);
  const restartedPid = await waitFor(async () => {
    const shell = '$p = Get-Process lumawb-desktop -ErrorAction SilentlyContinue | ' +
      'Where-Object { $_.Path -eq $env:LUMAWB_TEST_APP -and $_.Id -ne $env:LUMAWB_TEST_OLD_PID }; ' +
      'if ($p) { $p.Id | Select-Object -First 1 }';
    const {stdout} = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', shell], {
      env: {...process.env, LUMAWB_TEST_APP: installedBinary, LUMAWB_TEST_OLD_PID: String(first.pid)},
      timeout: 8000,
    });
    return Number(stdout.trim()) || false;
  }, 90000);
  proof.automatic_relaunch_observed = restartedPid !== first.pid;
  await writeFile(output, JSON.stringify(proof, null, 2));

  stage = 'connecting to the updater-relaunched app';
  try {
    await connectApp();
  } catch {
    // NSIS can relaunch through Explorer without the test-only WebView2 flags.
    // Check the app and its persisted settings in a fresh debug-enabled process.
    process.kill(restartedPid);
    await openInstalledApp();
    proof.settings_checked_after_debug_relaunch = true;
  }
  const installed = await waitFor(async () => {
    const state = await readUpgradeState();
    return state.remote.ready && /0\.3\.0-beta\.7/.test(state.version) && state;
  });
  assert.equal(installed.port, port);
  assert.equal(installed.remote.installationId, prior.remote.installationId);
  assert.equal(installed.remote.enabled, true);
  assert.equal(installed.remote.heartbeatEnabled, false);
  proof.version_after_relaunch = '0.3.0-beta.7';
  proof.same_installation = true;
  proof.same_port = true;
  proof.diagnostics_preference_preserved = true;
  proof.heartbeat_off = true;
  await writeFile(output, JSON.stringify(proof, null, 2));
  socket.close();
}

try {
  const first = await openInstalledApp();
  await waitFor(async () => {
    try { return (await nativeStatus()).remoteLogging.ready; } catch { return false; }
  });
  await evaluate(() => document.querySelector('[data-view="settings"]').click());
  if (upgradeTest) {
    await exercisePublishedUpgrade(first);
  } else {
    const initial = await screen();
    assert.match(initial.version, /0\.3\.0-beta\.7/);
    assert(initial.status.configured && !initial.checked && !initial.reference && initial.needsCode);
    assert.equal(initial.status.pendingCount, 0);
    assert(initial.heartbeatOff);
    const proof = { installer_sha256: installerSha256, version: initial.version, clean_launch: true, default_sharing_off: true, default_heartbeat_off: true, collector_configured: true, beta_feed: betaFeed };
    if (enrollmentCode) await exerciseHeartbeat(first, proof);
    else await closeApp(first);
    await writeFile(output, `${JSON.stringify(proof, null, 2)}\n`);
  }
} catch {
  console.error(`Windows installed app verification failed during ${stage}.`);
  process.exitCode = 1;
} finally {
  for (const child of children) await closeApp(child);
}
