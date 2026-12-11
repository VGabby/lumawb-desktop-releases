import assert from 'node:assert/strict';
import { once } from 'node:events';
import { execFile, spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { setTimeout as pause } from 'node:timers/promises';
import { promisify } from 'node:util';

const [installedBinary, origin, output, installerSha256] = process.argv.slice(2);
const enrollmentCode = process.env.LUMAWB_BETA8_PACKAGE_TEST_CODE;
const upgradeTest = process.env.LUMAWB_BETA8_UPGRADE_CHECK === 'true';
delete process.env.LUMAWB_BETA8_PACKAGE_TEST_CODE;
if (enrollmentCode) assert(/^[A-Za-z0-9_-]{43}$/.test(enrollmentCode), 'Expected a fresh test code');
assert(installedBinary && output && /^[a-f0-9]{64}$/.test(installerSha256), 'Pass installed application and verified installer metadata');
assert.equal(new URL(origin).origin, 'https://lumawb-remote-log-staging.openclaude-web.workers.dev');
const betaFeed = 'https://vgabby.github.io/lumawb-desktop-releases/beta/latest.json';
const packaged = await readFile(installedBinary);
assert(packaged.includes(betaFeed), 'Installed Beta must contain the beta feed address');
assert(packaged.includes(origin), 'Installed Beta must contain the approved collector origin');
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
const nativeStatus = () => evaluate(() => window.__TAURI_INTERNALS__.invoke('get_status'));

async function exercisePublishedUpgrade(first) {
  assert(enrollmentCode, 'An isolated Beta 7 enrollment is required');
  const port = await unusedPort();
  stage = 'recording the Beta 7 settings and enrollment';
  const readUpgradeState = () => evaluate(async () => {
    const invoke = name => window.__TAURI_INTERNALS__.invoke(name);
    const [status, settings] = await Promise.all([invoke('get_status'), invoke('get_settings')]);
    return { version: document.getElementById('app-version').textContent, remote: status.remoteLogging, port: settings.port };
  });
  assert.match((await readUpgradeState()).version, /0\.3\.0-beta\.7/);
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
    previous: '0.3.0-beta.7',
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
    return /\b0\.3\.0-beta\.8\b/.test(document.getElementById('update-title').textContent) &&
      !button.disabled && !button.classList.contains('hidden');
  }), 45000);
  proof.offered = '0.3.0-beta.8';
  await writeFile(output, JSON.stringify(proof, null, 2));
  stage = 'installing the signed update and waiting for the Beta 7 process to exit';
  await evaluate(() => { document.getElementById('install-update').click(); });
  await waitFor(() => !children.has(first), 150_000);
  socket.close();

  stage = 'observing an automatic restart by the installer';
  const run = promisify(execFile);
  const restartedPid = await waitFor(async () => {
    try {
      const {stdout} = await run('tasklist.exe', [
        '/FI', 'IMAGENAME eq lumawb-desktop.exe', '/FO', 'CSV', '/NH',
      ], {timeout: 8000, windowsHide: true});
      return stdout.split(/\r?\n/)
        .map(line => Number(/^"lumawb-desktop\.exe","(\d+)"/i.exec(line)?.[1]))
        .find(pid => Number.isInteger(pid) && pid > 0 && pid !== first.pid);
    } catch {
      return false;
    }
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
    return state.remote.ready && /0\.3\.0-beta\.8/.test(state.version) && state;
  });
  assert.equal(installed.port, port);
  assert.equal(installed.remote.installationId, prior.remote.installationId);
  assert.equal(installed.remote.enabled, true);
  assert.equal(installed.remote.heartbeatEnabled, false);
  await evaluate(() => document.querySelector('[data-view="settings"]').click());
  await waitFor(() => evaluate(() => {
    const panel = document.getElementById('support-reporting');
    if (!panel || panel.open || document.getElementById('support-state').textContent !== 'Connected') return false;
    return document.getElementById('remote-logging-title').textContent === 'Support reporting';
  }));
  proof.compact_support_reporting = true;
  proof.version_after_relaunch = '0.3.0-beta.8';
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
    assert.match(initial.version, /0\.3\.0-beta\.8/);
    assert(initial.status.configured && !initial.checked && !initial.reference && initial.needsCode);
    assert.equal(initial.status.pendingCount, 0);
    assert(initial.heartbeatOff);
    const proof = { installer_sha256: installerSha256, version: initial.version, clean_launch: true, default_sharing_off: true, default_heartbeat_off: true, collector_configured: true, beta_feed: betaFeed };
    assert(await evaluate(() => document.getElementById('support-state').textContent === 'Off' &&
      !document.getElementById('support-reporting').open &&
      !document.getElementById('support-enter-code').classList.contains('hidden')));
    proof.compact_support_reporting = true;
    await closeApp(first);
    await writeFile(output, `${JSON.stringify(proof, null, 2)}\n`);
  }
} catch {
  console.error(`Windows installed app verification failed during ${stage}.`);
  process.exitCode = 1;
} finally {
  for (const child of children) await closeApp(child);
}
