#!/usr/bin/env node
/**
 * E2E Smoke Test Otomatis & Gerbang Regresi — KosKita Simulator
 * Zero-dependency (Node >= 22 + Chrome/Chromium headless via CDP).
 *
 * Menjalankan:
 *  1. Build (`npm run build`) + `vite preview` lokal.
 *  2. Viewport HP landscape 844×390: cek `?selftest=1`, 0 pageerror, 0 console.error,
 *     glError === 0, & kanvas 3D tidak hitam pekat/kosong.
 *  3. Start game baru → Character Creator → Intro → masuk halaman Kos utama.
 *  4. Buka HP Juragan, cek aplikasi utama (Kamar, Toko, Tugas), tutup HP.
 *  5. Simpan & muat ulang save lengkap (saldo, penghuni menunggak, furnitur,
 *     progres bab, Laundry, usaha sampingan, fokus, area) lalu klik Lanjutkan
 *     Main sampai masuk gameplay & HP Juragan menampilkan data tersebut.
 */

import { pathToFileURL } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';
import { OWNER_FURNITURE_CATALOG, ROOM_MENUS, isSpecial } from '../src/game/core/ownerFurniture.ts';
import { checkPhone } from './phone-e2e.mjs';
import { resolveSmokeViewport } from './e2e-viewports.ts';

const viewportArg = process.argv.find((s) => s.startsWith('--viewport='))?.split('=')[1] ?? 'landscape';
const VIEWPORT = resolveSmokeViewport(viewportArg);
const SKIP_BUILD = process.argv.includes('--skip-build');
const SAVE_KEY = 'juragan_kos_save_v1';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

function findChromeBinary() {
  const usable = (bin) => {
    const probe = spawnSync(bin, ['--version'], { encoding: 'utf8', timeout: 5_000 });
    return probe.status === 0 && /Chrom/i.test(probe.stdout ?? '');
  };
  if (process.env.CHROME_PATH) {
    return existsSync(process.env.CHROME_PATH) && usable(process.env.CHROME_PATH) ? process.env.CHROME_PATH : null;
  }
  const candidates = ['google-chrome', 'chromium', 'chromium-browser', 'google-chrome-stable'];
  for (const bin of candidates) {
    const res = spawnSync('which', [bin], { encoding: 'utf8' });
    if (res.status === 0 && res.stdout.trim() && usable(res.stdout.trim())) {
      return res.stdout.trim();
    }
  }
  return null;
}

async function waitForHttp(url, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())) });
      if (res.ok) return;
    } catch {
      // server belum siap
    }
    await sleep(200);
  }
  throw new Error(`Timeout menunggu server siap di ${url}`);
}

// Opt in only on CPU-bound software renderers. Keep default CI budgets and all assertions.
const waitScale = Math.min(4, Math.max(1, Number(process.env.SMOKE_WAIT_SCALE) || 1));
const COMMAND_TIMEOUT_MS = 45_000 * waitScale;
const SHUTDOWN_MS = 2_000;

export class CdpClient {
  constructor(ws, commandTimeout = COMMAND_TIMEOUT_MS) {
    this.commandTimeout = commandTimeout;
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    ws.addEventListener('close', () => this.rejectPending('koneksi ditutup'), { once: true });
    ws.addEventListener('error', () => this.rejectPending('koneksi gagal'), { once: true });
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (typeof msg.id === 'number') {
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          clearTimeout(p.timer);
          if (msg.error) p.reject(new Error(`CDP ${msg.error.code}: ${msg.error.message}`));
          else p.resolve(msg.result);
        }
      } else if (msg.method) {
        const list = this.listeners.get(msg.method);
        if (list) {
          for (const fn of list) fn(msg.params);
        }
      }
    });
  }

  on(method, fn) {
    const list = this.listeners.get(method) ?? [];
    list.push(fn);
    this.listeners.set(method, list);
  }

  rejectPending(reason) {
    this.disconnected = reason;
    for (const { timer, reject, method } of this.pending.values()) {
      clearTimeout(timer);
      reject(new Error(`CDP ${method}: ${reason}`));
    }
    this.pending.clear();
  }

  send(method, params = {}, timeout = this.commandTimeout, label = method) {
    if (this.disconnected) return Promise.reject(new Error(`CDP ${method}: ${this.disconnected}`));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = timeout && setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timeout CDP ${method} (${label}, ${timeout} ms)`));
      }, timeout);
      this.pending.set(id, { resolve, reject, timer, method });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err);
      }
    });
  }

  async eval(expression, timeout, label) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    }, timeout, label);
    if (res.exceptionDetails) {
      throw new Error(`Eval exception: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text || JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result ? res.result.value : undefined;
  }

  async waitFor(predicateExpr, label, timeoutMs = 15_000, intervalMs = 150) {
    const deadline = Date.now() + timeoutMs * waitScale;
    while (Date.now() < deadline) {
      try {
        const ok = await this.eval(`Boolean(${predicateExpr})`, Math.max(1, deadline - Date.now()), label);
        if (ok) return;
      } catch (err) {
        // CDP may invalidate the execution context while the document is reloading.
        if (!/navigated or closed|execution context was destroyed|cannot find context with specified id/i.test(String(err))) throw err;
      }
      await sleep(Math.min(intervalMs, Math.max(0, deadline - Date.now())));
    }
    throw new Error(`Timeout menunggu kondisi: ${label}`);
  }

  /**
   * Navigasi ke URL baru. Chrome bisa mengganti proses target saat navigasi lintas-origin
   * (about:blank → http) sehingga balasan CDP berupa -32000 "Inspected target navigated or
   * closed"; halamannya tetap berpindah, jadi balasan itu diabaikan dan kondisi ditunggu saja.
   */
  async navigate(url) {
    try {
      const result = await this.send('Page.navigate', { url });
      if (result.errorText) throw new Error(`Navigasi ${url} gagal: ${result.errorText}`);
    } catch (err) {
      if (!String(err).includes('navigated or closed')) throw err;
    }
  }

  async reload() {
    try {
      await this.send('Page.reload', { ignoreCache: true });
    } catch (err) {
      if (!String(err).includes('navigated or closed')) throw err;
    }
  }

  async click(selector, label = selector) {
    await this.waitFor(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el || el.closest('.hidden')) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; })()`,
      `tombol terlihat (${label})`
    );
    await this.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) throw new Error('Elemen tidak ditemukan: ' + ${JSON.stringify(selector)});
      el.click();
    })()`);
  }

  close() {
    this.rejectPending('sesi berakhir');
    try {
      this.ws.close();
    } catch {
      // ignore
    }
  }
}

async function connectCdp(cdpPort, targetId, commandTimeout) {
  const listUrl = `http://127.0.0.1:${cdpPort}/json/list`;
  // Chrome di runner CI bersama kadang butuh puluhan detik untuk membuka target pertamanya.
  const deadline = Date.now() + 45_000;
  let wsUrl = null;
  let lastTargets = [];
  while (Date.now() < deadline) {
    try {
      const res = await fetch(listUrl, { signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())) });
      if (res.ok) {
        const targets = await res.json();
        lastTargets = Array.isArray(targets) ? targets.map((t) => `${t.type}:${t.url}`) : [];
        const page = targets.find((t) => t.type === 'page' && (!targetId || t.id === targetId) && t.webSocketDebuggerUrl);
        if (page) {
          wsUrl = page.webSocketDebuggerUrl;
          break;
        }
      }
    } catch {
      // chrome belum siap
    }
    await sleep(200);
  }
  if (!wsUrl) {
    throw new Error(`Gagal menemukan target page CDP Chrome (target terlihat: ${lastTargets.join(', ') || 'tidak ada'}).`);
  }

  const ws = new WebSocket(wsUrl);
  let timer;
  try {
    await new Promise((resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error('Timeout membuka koneksi CDP'));
        ws.close();
      }, Math.max(1, deadline - Date.now()));
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', () => reject(new Error('Gagal membuka CDP')), { once: true });
      ws.addEventListener('close', () => reject(new Error('CDP ditutup sebelum siap')), { once: true });
    });
    return new CdpClient(ws, commandTimeout);
  } finally {
    clearTimeout(timer);
  }
}

async function sampleCanvasNonBlack(cdp) {
  // Baca sampel piksel langsung dari WebGL canvas (via toDataURL → 2D canvas) atau PNG screenshot
  const stats = await cdp.eval(`(async () => {
    const canvas = document.querySelector('#game-container canvas') || document.querySelector('canvas');
    if (!canvas || canvas.width < 100 || canvas.height < 100) {
      return { ok: false, reason: 'canvas tidak ditemukan atau terlalu kecil', width: canvas?.width ?? 0, height: canvas?.height ?? 0 };
    }
    // Cek glError pada konteks WebGL aktif jika tersedia
    let glError = 0;
    try {
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (gl) glError = gl.getError();
    } catch {}
    return { ok: true, width: canvas.width, height: canvas.height, glError };
  })()`);

  if (!stats?.ok) {
    throw new Error(`Canvas 3D tidak valid: ${JSON.stringify(stats)}`);
  }
  if (stats.glError !== 0) {
    throw new Error(`WebGL error terdeteksi: glError=${stats.glError}`);
  }

  // Ambil screenshot halaman 844x390 via CDP lalu verifikasi piksel tidak hitam pekat/kosong
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  const pixelStats = await cdp.eval(`(async () => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + ${JSON.stringify(shot.data)};
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 74;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let sumLum = 0;
    let nonBlack = 0;
    const total = c.width * c.height;
    let minLum = 255;
    let maxLum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      sumLum += lum;
      if (lum > 10) nonBlack++;
      if (lum < minLum) minLum = lum;
      if (lum > maxLum) maxLum = lum;
    }
    return {
      meanLum: +(sumLum / total).toFixed(2),
      nonBlackRatio: +(nonBlack / total).toFixed(3),
      contrast: +(maxLum - minLum).toFixed(1),
    };
  })()`);

  if (pixelStats.nonBlackRatio < 0.2 || pixelStats.meanLum < 12 || pixelStats.contrast < 15) {
    throw new Error(`Kanvas 3D tampak hitam pekat/kosong: ${JSON.stringify(pixelStats)}`);
  }
  return { ...stats, ...pixelStats };
}

async function stopChild(child) {
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return;
  await new Promise(resolve => {
    const timer = setTimeout(() => child.kill('SIGKILL'), SHUTDOWN_MS);
    child.once('exit', () => { clearTimeout(timer); resolve(); });
    child.kill('SIGTERM');
  });
}

// Di laptop, selesaikan HP sebelum WebGL. Di Actions, tumpangkan HP dengan boot game.
export async function runSmokeStages(runStage, parallel) {
  if (!parallel) {
    await runStage('HP');
    await runStage('gameplay');
    return;
  }
  const results = await Promise.allSettled([runStage('HP'), runStage('gameplay')]);
  const failures = results.filter(r => r.status === 'rejected');
  if (failures.length) throw new Error(failures.map(r => r.reason?.message ?? String(r.reason)).join('\n'));
}

async function run() {
  if (process.argv.includes('--android')) {
    if (!process.argv.includes('--benchmark')) throw Error('--android memerlukan --benchmark');
    const { runAndroid } = await import('./android-benchmark.mjs');
    return runAndroid((port, target) => connectCdp(port, target, 0));
  }
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    console.error('Chrome/Chromium tidak ditemukan atau tidak dapat dijalankan. Set CHROME_PATH ke executable yang valid atau instal google-chrome/chromium.');
    process.exit(1);
  }

  const diagnostic = ['--lake-soak', '--benchmark', '--gameplay'].some(flag => process.argv.includes(flag));
  if (!diagnostic && process.argv.includes('--phone-only')) return runStage(chromeBin, 'HP');
  if (!SKIP_BUILD) {
    console.log('[1/6] Menjalankan npm run build...');
    const build = spawnSync('npm', ['run', 'build'], { stdio: 'inherit' });
    if (build.status !== 0) process.exit(build.status ?? 1);
  }

  if (diagnostic) return runStage(chromeBin, 'diagnostik');
  await runSmokeStages(stage => runStage(chromeBin, stage), process.env.GITHUB_ACTIONS === 'true');
  console.log('\n✅ E2E SMOKE SUITE LOLOS 100% (gameplay, save, WebGL dan HP).');
}

async function runStage(chromeBin, stage) {
  const started = performance.now();
  const phoneOnly = stage === 'HP';
  const previewPort = phoneOnly ? null : await getFreePort();
  const cdpPort = await getFreePort();
  const userDataDir = mkdtempSync(join(tmpdir(), 'koskita-e2e-'));
  const baseUrl = phoneOnly ? null : `http://127.0.0.1:${previewPort}`;

  const previewProc = phoneOnly ? null : spawn(
    process.execPath,
    [
      join(process.cwd(), 'node_modules/vite/bin/vite.js'),
      'preview',
      '--host',
      '127.0.0.1',
      '--port',
      String(previewPort),
      '--strictPort',
      '--bypass-lock',
    ],
    { stdio: 'ignore' }
  );

  let chromeProc = null;
  let cdp = null;
  const pageErrors = [];
  const consoleErrors = [];
  const invalidAssets = new Set();

  try {
    if (phoneOnly) console.log('[HP] Chromium terpisah untuk fixture HP');
    else {
      await waitForHttp(baseUrl);
      console.log(`[2/6] Vite preview aktif di ${baseUrl}, meluncurkan Chrome headless (${VIEWPORT.width}×${VIEWPORT.height})...`);
    }
    chromeProc = spawn(
      chromeBin,
      [
        '--headless=new',
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu-sandbox',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        // Cegah rAF/timer di-throttle saat jendela headless tidak aktif (boot game bergantung rAF).
        '--disable-background-timer-throttling',
        '--disable-renderer-backgrounding',
        '--disable-backgrounding-occluded-windows',
        `--remote-debugging-port=${cdpPort}`,
        `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
        `--user-data-dir=${userDataDir}`,
        'about:blank',
      ],
      { stdio: 'ignore' }
    );

    // Benchmark/soak memiliki evaluasi panjang dan deadline sendiri.
    cdp = await connectCdp(cdpPort, undefined, stage === 'diagnostik' ? 0 : COMMAND_TIMEOUT_MS);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Network.setBypassServiceWorker', { bypass: true });
    // Installed before app scripts in every fresh document; no instrumentation in normal gameplay.
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: 'window.__kosE2EAssetDiagnostics = true;',
    });
    // Service worker situs mendaftar saat load pertama lalu me-reload halaman begitu ia
    // mengambil kendali (`controllerchange`). Reload itu membuat navigasi CDP gagal
    // "-32000 Inspected target navigated or closed" dan ringkasan self-test ter-reset di
    // tengah jalan. Untuk smoke test, pendaftaran SW dinonaktifkan (aplikasi tetap jalan
    // normal tanpa cache offline).
    try {
      await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
        source:
          'if (navigator.serviceWorker) { try { navigator.serviceWorker.register = function () { return new Promise(function () {}); }; } catch (e) {} }',
      });
    } catch {
      // Blokir SW hanya pengaman tambahan; abaikan bila CDP tidak mendukung.
    }
    try {
      await cdp.send('Page.bringToFront');
    } catch {
      // headless lama tidak selalu mendukung bringToFront
    }
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: VIEWPORT.width,
      height: VIEWPORT.height,
      deviceScaleFactor: VIEWPORT.deviceScaleFactor,
      mobile: VIEWPORT.mobile,
      screenOrientation: VIEWPORT.screenOrientation,
    });
    await cdp.send('Emulation.setTouchEmulationEnabled', {
      enabled: VIEWPORT.mobile,
      ...(VIEWPORT.mobile ? { maxTouchPoints: 5 } : {}),
    });

    cdp.on('Runtime.exceptionThrown', (params) => {
      const desc = params?.exceptionDetails?.exception?.description || params?.exceptionDetails?.text || 'Uncaught exception';
      pageErrors.push(desc);
    });
    cdp.on('Runtime.consoleAPICalled', (params) => {
      if (params.type === 'error') {
        const text = (params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        consoleErrors.push(text);
      }
    });

    if (process.argv.includes('--lake-soak')) {
      const { lakeSoak } = await import('./lake-soak.mjs');
      await lakeSoak(cdp, baseUrl);
      if (pageErrors.length || consoleErrors.length) throw new Error([...pageErrors, ...consoleErrors].join('\n'));
      return;
    }
    if (process.argv.includes('--benchmark') || process.argv.includes('--gameplay')) {
      const { benchmark } = await import('./phase2-benchmark.mjs');
      await benchmark(cdp);
      if (pageErrors.length || consoleErrors.length) throw new Error([...pageErrors, ...consoleErrors].join('\n'));
      return;
    }
    // Resource Timing hanya menyimpan dokumen saat ini. Dengarkan juga sebelum reload.
    cdp.on('Network.requestWillBeSent', ({ request }) => {
      if (request.url.includes('/undefined') && new URL(request.url).pathname.endsWith('/undefined')) {
        invalidAssets.add(request.url);
      }
    });
    const checkBrowser = async () => {
      const badPath = await cdp.eval(`performance.getEntriesByType('resource').some(r => new URL(r.name).pathname.endsWith('/undefined'))`);
      if (badPath || invalidAssets.size) throw new Error(`URL aset tidak valid saat ${stage}: ${[...invalidAssets].join(', ')}`);
      if (pageErrors.length || consoleErrors.length) throw new Error([...pageErrors, ...consoleErrors].join('\n'));
    };
    if (phoneOnly) {
      await checkPhone(cdp, { includeDesktop: viewportArg === 'desktop' });
      await checkBrowser();
      return;
    }

    // CDP network events can lose terminal events for cached/blob resources.
    // The actual Three LoadingManager balances starts/ends through model parse +
    // embedded textures; use that lifecycle, not raw network request IDs.
    const waitForAssets = async () => {
      const stallLimitMs = 45_000 * waitScale;
      const hardLimitMs = 120_000 * waitScale;
      const quietMs = 2_000;
      const startedAt = Date.now();
      let nextLogAt = startedAt + 10_000;
      await cdp.waitFor("typeof window.__kosAssetLoadSnapshot === 'function'", 'diagnostik loader 3D aktif', 30_000);
      while (true) {
        const snapshot = await cdp.eval('window.__kosAssetLoadSnapshot()');
        const now = Date.now();
        if (!snapshot || snapshot.errors.length || snapshot.unmatchedEnds.length) {
          throw new Error('Lifecycle aset 3D gagal: ' + JSON.stringify(snapshot));
        }
        if (snapshot.totalStarted > 0 && snapshot.pending.length === 0
          && now - Math.max(snapshot.lastActivityMs, startedAt) >= quietMs) return;
        const pending = snapshot.pending.map(item => `${item.url} (${item.count})`);
        if (now >= nextLogAt) {
          console.log(`      ⏳ Menunggu loader 3D (${pending.length} tersisa: ${pending.slice(0, 3).join(', ')})...`);
          nextLogAt = now + 10_000;
        }
        if (now - Math.max(snapshot.lastActivityMs, startedAt) >= stallLimitMs || now - startedAt >= hardLimitMs) {
          throw new Error('Loader 3D belum stabil: ' + JSON.stringify(snapshot));
        }
        await sleep(150);
      }
    };

    // The menu must be usable without creating a world or downloading its GLBs.
    const waitForTitle = async () => {
      await cdp.waitFor(`document.querySelector('#start-overlay')?.dataset.ready === '1'
        && !document.querySelector('#intro-overlay.show')
        && !document.querySelector('#btn-play')?.closest('.hidden')`, 'menu siap', 60_000);
      if (await cdp.eval(`Boolean(document.querySelector('#game-container canvas')) ||
        performance.getEntriesByType('resource').some(r => r.name.split('?')[0].endsWith('.glb'))`)) {
        throw new Error('Dunia 3D dimuat sebelum memilih main');
      }
      if (await cdp.eval(`!location.search && performance.getEntriesByType('resource').some(r =>
        ['three-', 'world-3d-', 'main-', 'phone-ui-'].some(prefix =>
          new URL(r.name).pathname.split('/').pop().startsWith(prefix) && r.name.endsWith('.js')))`)) {
        throw new Error('Modul gameplay sudah dimuat di menu awal');
      }
    };
    const waitForKos = async () => {
      await cdp.waitFor(`document.querySelector('#game-container canvas')
        && document.querySelector('.map-loading-progress progress')?.value === 100
        && !document.querySelector('#zone-transition-overlay.visible')`, 'peta kos siap', 150_000);
    };
    console.log('[3/6] Cek ?selftest=1 dan menu tanpa dunia 3D...');
    await cdp.navigate(`${baseUrl}/?selftest=1`);
    await waitForTitle();
    let selfTestSummary = { passCount: 0, failCount: 0 };
    // Boot di runner CI (SwiftShader) bisa jauh lebih lambat dari mesin lokal, jadi beri
    // waktu lebih dan pakai toast "Self-test lolos semua (N cek)" sebagai cadangan bila
    // modal ringkasannya belum sempat terisi.
    const selfTestDeadline = Date.now() + 60_000;
    while (Date.now() < selfTestDeadline) {
      try {
        selfTestSummary = await cdp.eval(`(() => {
          const text = document.getElementById('modal-body')?.textContent || '';
          let passCount = (text.match(/✓/g) || []).length;
          let failCount = (text.match(/✗/g) || []).length;
          if (passCount === 0 && failCount === 0) {
            const toast = document.getElementById('toast-container')?.textContent || '';
            const ok = toast.match(/lolos semua \\((\\d+) cek\\)/);
            if (ok) passCount = Number(ok[1]);
            else if (/Self-test gagal/i.test(toast)) failCount = 1;
          }
          return { passCount, failCount };
        })()`);
        if (selfTestSummary.passCount > 0 || selfTestSummary.failCount > 0) break;
      } catch (err) {
        if (!String(err).includes('navigated or closed')) throw err;
      }
      await sleep(250);
    }
    if (selfTestSummary.passCount === 0 || selfTestSummary.failCount > 0) {
      throw new Error(`?selftest=1 gagal: ${JSON.stringify(selfTestSummary)}`);
    }
    await sleep(600);
    // --- CHECK 2: Start Game Baru → Intro → Masuk Halaman Kos Utama ---
    console.log('[4/6] Uji alur Start Game Baru → Intro → Halaman Kos utama...');
    // Gunakan origin/profil yang sama tanpa menghapus save setelah self-test.
    // Regresi yang ingin dibuktikan: lifecycle pada preview title tidak boleh
    // membuat save palsu ketika pemain belum memilih karakter.
    const selftestTimeOrigin = await cdp.eval('performance.timeOrigin');
    await cdp.navigate(baseUrl);
    await cdp.waitFor(`performance.timeOrigin !== ${JSON.stringify(selftestTimeOrigin)} && location.search === ''`, 'dokumen game baru', 60_000);
    await waitForTitle();
    const freshTitle = await cdp.eval(`({
      hasSave: Boolean(localStorage.getItem(${JSON.stringify(SAVE_KEY)})),
      isContinue: document.getElementById('btn-play')?.classList.contains('is-continue')
    })`);
    if (freshTitle.hasSave || freshTitle.isContinue) {
      throw new Error('Preview title membuat autosave sebelum konfirmasi karakter: ' + JSON.stringify(freshTitle));
    }
    await cdp.click('#btn-play', 'Mulai Bermain');
    if (!await cdp.eval(`Boolean(document.querySelector('#creator-overlay:not(.hidden) .picker-card'))`)) {
      throw new Error('Pilihan karakter harus langsung tampil sebelum modul 3D selesai dimuat');
    }

    // Tunggu layar berikutnya: Character Creator (pemain baru) atau langsung modal intro Hari 1.
    await cdp.waitFor(
      `(() => {
        const vis = (id) => { const el = document.getElementById(id); if (!el || el.closest('.hidden')) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
        return vis('btn-creator-confirm') || vis('btn-start-intro-walk');
      })()`,
      'Character Creator atau surat pengantar Intro',
      30_000
    );
    const hasCreatorConfirm = await cdp.eval(
      `(() => { const el = document.getElementById('btn-creator-confirm'); if (!el || el.closest('.hidden')) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; })()`
    );
    if (hasCreatorConfirm) {
      await cdp.click('#btn-creator-confirm', 'Konfirmasi Karakter');
    }

    await waitForKos();
    await waitForAssets();
    const canvasCheck = await sampleCanvasNonBlack(cdp);
    console.log(`      ✓ ?selftest=1 lolos (${selfTestSummary.passCount} cek), glError=${canvasCheck.glError}, meanLum=${canvasCheck.meanLum}, nonBlack=${canvasCheck.nonBlackRatio}`);

    // Kepulangan → meja → surat → pilihan → pintu → Pak RT → tur lingkungan
    // → tur HUD. Lapisan mana pun bisa muncul lebih dulu (atau langsung selesai bila save lama),
    // jadi setiap tombol lewati/tekan ditekan bergantian sampai HUD halaman Kos benar-benar aktif.
    // Runner CI bisa lambat (SwiftShader): beri waktu longgar & simpan snapshot terakhir untuk diagnosis.
    const fullIntro = process.argv.includes('--full-intro');
    const introDeadline = Date.now() + waitScale * (fullIntro ? 300_000 : 150_000);
    const homeSteps = new Set();
    let clickedStartWalk = false;
    let enteredGame = false;
    let lastIntroSnapshot = null;
    const villageLocations = new Set();
    const skipVillage = process.argv.includes('--skip-village');
    while (Date.now() < introDeadline) {
      const snapshot = await cdp.eval(`(() => {
        const vis = (id) => {
          const el = document.getElementById(id);
          if (!el || el.closest('.hidden')) return false;
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
        };
        return {
          inGame: Boolean(document.getElementById('start-overlay')?.classList.contains('hidden')
            && document.getElementById('creator-overlay')?.classList.contains('hidden')
            && !document.body.classList.contains('on-title-screen')
            && document.getElementById('hud-day-val')?.textContent
            && vis('btn-phone')
            && getComputedStyle(document.getElementById('btn-phone')).pointerEvents !== 'none'
            && !document.body.classList.contains('cutscene-locked')
            && !document.body.classList.contains('hud-tour-active')
            && document.getElementById('modal-backdrop')?.classList.contains('hidden')
            && document.getElementById('rpg-dialogue-overlay')?.classList.contains('hidden')),
          onTitleScreen: document.body.classList.contains('on-title-screen'),
          creatorVisible: vis('btn-creator-confirm'),
          cutsceneLocked: document.body.classList.contains('cutscene-locked'),
          home: document.querySelector('.homecoming')?.dataset.step,
          fallback: Boolean(document.querySelector('.homecoming.hc-simple')),
          startWalk: vis('btn-start-intro-walk'),
          skipCin: vis('btn-skip-intro-cin'),
          nameKos: vis('btn-confirm-intro-kos'),
          rpgChoice: Boolean(document.querySelector('#rpg-dialogue-choices .rpg-choice-btn') && vis('rpg-dialogue-choices')),
          village: document.querySelector('.village-cinematic')?.dataset.location || '',
          villageReady: document.querySelector('.village-cinematic')?.dataset.ready === 'true',
          skipGuide: vis('btn-onboarding-guide-skip'),
          closeDialogue: vis('rpg-dialogue-close'),
          hudTourSkip: vis('hud-tour-skip'),
          modalTitle: document.getElementById('modal-title')?.textContent || '',
          modalOpen: !document.getElementById('modal-backdrop')?.classList.contains('hidden'),
        };
      })()`);
      lastIntroSnapshot = snapshot;
      const press = async (id) => {
        await cdp.eval(`(() => { const el = document.getElementById(${JSON.stringify(id)}); if (el) el.click(); })()`);
      };
      if (snapshot.fallback) throw new Error('Prolog 3D jatuh ke mode cadangan.');
      if (snapshot.home && !homeSteps.has(snapshot.home)) {
        homeSteps.add(snapshot.home);
        console.log('      ✓ Prolog: ' + snapshot.home);
      }
      if (snapshot.home === 'desk' || snapshot.home === 'door') {
        // Langkah bisa berubah di antara snapshot dan klik pada runner lambat.
        const button = snapshot.home === 'desk' ? '#hc-target' : '#hc-action';
        await cdp.eval(`(() => {
          const el = document.querySelector('.homecoming[data-step="${snapshot.home}"] ${button}');
          if (!el || el.closest('.hidden') || !el.checkVisibility() || el.disabled) return;
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) el.click();
        })()`);
      } else if (snapshot.home === 'letter') {
        await cdp.click('#hc-keep', 'Simpan surat di meja');
        // The DOM follows the simulation on the next rendered frame. Don't press
        // the disappearing button twice when SwiftShader takes longer than 200 ms.
        await cdp.waitFor("document.querySelector('.homecoming')?.dataset.step === 'choices'",
          'Pilihan muncul setelah menyimpan surat');
      } else if (snapshot.startWalk && !clickedStartWalk) {
        // Phase 9: pilihan motivasi wajib ada, tersimpan, dan tidak menghalangi skip.
        const introChoice = await cdp.eval(`(() => {
          const button = document.querySelector('[data-motivation="awal_baru"]');
          if (!button) return false;
          button.click();
          return document.querySelector('[data-motivation="awal_baru"]')?.getAttribute('aria-pressed') === 'true';
        })()`);
        if (!introChoice) throw new Error('Pilihan motivasi prolog tidak bisa dipilih.');
        await press('btn-start-intro-walk');
        clickedStartWalk = true;
      } else if (snapshot.skipCin && !fullIntro && snapshot.home !== 'loading') {
        await press('btn-skip-intro-cin');
      } else if (snapshot.village) {
        if (snapshot.villageReady && !villageLocations.has(snapshot.village)) {
          villageLocations.add(snapshot.village);
          if (!snapshot.cutsceneLocked) throw new Error('HUD terbuka saat tur lingkungan');
          console.log(`      ✓ Tur: ${snapshot.village}`);
          if (skipVillage) await press('village-cinematic-skip');
          else await press('village-cinematic-next');
        }
      } else if (snapshot.nameKos) {
        await press('btn-confirm-intro-kos');
      } else if (snapshot.rpgChoice && snapshot.cutsceneLocked) {
        await cdp.eval("document.querySelector('#rpg-dialogue-choices .rpg-choice-btn')?.click()");
      } else if (snapshot.skipGuide) {
        await press('btn-onboarding-guide-skip');
      } else if (snapshot.closeDialogue) {
        await press('rpg-dialogue-close');
      } else if (snapshot.hudTourSkip) {
        await press('hud-tour-skip');
      } else if (clickedStartWalk && snapshot.inGame) {
        enteredGame = true;
        break;
      }
      await sleep(200);
    }
    if (!enteredGame) {
      throw new Error(
        `Timeout menunggu masuk halaman Kos utama setelah alur intro Hari 1 (snapshot terakhir: ${JSON.stringify(lastIntroSnapshot)}).`
      );
    }
    if (['desk','letter','choices','door','greeting'].some(step=>!homeSteps.has(step))) {
      throw new Error('Tahapan kepulangan tidak lengkap: ' + [...homeSteps].join(', '));
    }
    if (villageLocations.size !== (skipVillage ? 1 : 4)) {
      throw new Error('Tur lingkungan tidak lengkap: ' + [...villageLocations].join(', '));
    }
    if (await cdp.eval("Boolean(document.querySelector('.homecoming, .village-cinematic, .village-cinematic-shade'))")) {
      throw new Error('Overlay tur belum dibersihkan.');
    }
    console.log('      ✓ Character Creator dan intro Hari 1 selesai; HUD tidak terkunci.');
    await sleep(800);
    const introSaved = await cdp.eval(`(() => {
      const raw = localStorage.getItem(${JSON.stringify(SAVE_KEY)});
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      const st = typeof parsed.state === 'string' ? JSON.parse(parsed.state) : (parsed.state ?? parsed);
      return st.story?.prologueSeen === true && st.introNarrative?.motivation === 'awal_baru';
    })()`);
    if (!introSaved) throw new Error('Prolog selesai atau pilihan motivasi tidak tersimpan.');

    // Pastikan kanvas 3D in-game juga render dengan baik (tidak hitam pekat)
    const inGameCanvas = await sampleCanvasNonBlack(cdp);
    console.log(`      ✓ Masuk Kos utama (meanLum=${inGameCanvas.meanLum}, glError=${inGameCanvas.glError})`);

    // --- CHECK 3: Buka HP Juragan, cek aplikasi utama, tutup HP ---
    console.log('[5/6] Uji buka HP Juragan, navigasi aplikasi utama, & tutup HP...');
    await cdp.click('#btn-phone', 'Tombol HP Juragan');
    await cdp.waitFor(
      `!document.getElementById('phone-overlay')?.classList.contains('hidden')`,
      'HP Juragan terbuka',
      10_000
    );
    // Lewati Panduan HP jika muncul pada sesi baru
    await sleep(250);
    const hasPhoneGuide = await cdp.eval(`Boolean(document.getElementById('btn-dismiss-phone-guide'))`);
    if (hasPhoneGuide) {
      await cdp.click('#btn-dismiss-phone-guide', 'Lewati Panduan HP');
      await sleep(200);
    }
    const appIds = await cdp.eval(`Array.from(document.querySelectorAll('button.phone-app-icon[data-app]')).map((b) => b.getAttribute('data-app'))`);
    if (!Array.isArray(appIds) || appIds.length < 4) {
      throw new Error(`Daftar aplikasi HP Juragan tidak lengkap: ${JSON.stringify(appIds)}`);
    }
    for (const app of ['rooms', 'shop', 'bank', 'calendar']) {
      if (!appIds.includes(app)) {
        throw new Error(`Aplikasi wajib "${app}" tidak ditemukan di beranda HP Juragan.`);
      }
      await cdp.click(`button.phone-app-icon[data-app="${app}"]`, `App ${app}`);
      await sleep(250);
      const bodyLen = await cdp.eval(`(document.getElementById('phone-screen-body')?.textContent || '').trim().length`);
      if (bodyLen < 10) {
        throw new Error(`Layar aplikasi "${app}" kosong (panjang teks=${bodyLen}).`);
      }
      await cdp.click('#phone-home-bar', 'Beranda HP');
      await sleep(200);
    }
    await cdp.click('#phone-nav-close', 'Tutup HP Juragan');
    await cdp.waitFor(
      `document.getElementById('phone-overlay')?.classList.contains('hidden')`,
      'HP Juragan tertutup',
      5_000
    );
    console.log(`      ✓ HP Juragan OK (${appIds.length} aplikasi, rooms/shop/bank/calendar dirender & ditutup mulus)`);

    // Owner-room diorama regression: use the same map and camera controls as players.
    console.log('      Uji interior Rumah Juragan: masuk, zoom lebar, keluar...');
    await cdp.click('#btn-phone');
    await cdp.click('button.phone-app-icon[data-app="peta"]');
    await cdp.click('dialog.village[open] [data-map-place="rumah_juragan"]');
    await cdp.click('[data-map-owner-room]');
    await cdp.waitFor("!document.getElementById('btn-owner-decor')?.classList.contains('hidden') && document.getElementById('phone-overlay')?.classList.contains('hidden')", 'masuk Rumah Juragan', 15_000);
    await sleep(800);
    await cdp.click('#btn-cam-menu');
    await cdp.click('[data-cam-preset="lebar"]');
    // The preset may close the menu on selection.
    if (await cdp.eval("!document.getElementById('camera-panel')?.classList.contains('hidden')")) await cdp.click('#btn-cam-menu');
    await sleep(1000);
    if (VIEWPORT.mobile) {
      // Both fingers must be in the same control half to start pinch zoom.
      const y = Math.round(VIEWPORT.height * 0.47);
      const points = (a, b) => [{ x: Math.round(VIEWPORT.width * a), y, id: 0 }, { x: Math.round(VIEWPORT.width * b), y, id: 1 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(0.21, 0.42) });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(0.29, 0.34) });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    await sleep(900);
    const ownerCanvas = await sampleCanvasNonBlack(cdp);
    const roomShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    const neutralRatio = await cdp.eval(`(async () => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + ${JSON.stringify(roomShot.data)};
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 160; canvas.height = 74;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, 160, 74);
      const data = ctx.getImageData(0, 0, 160, 74).data;
      let neutral = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        if (r >= 185 && r - g >= 0 && r - g <= 25 && g - b >= 0 && g - b <= 32 && b >= 155) neutral++;
      }
      return neutral / (160 * 74);
    })()`);
    if (neutralRatio < 0.25) throw new Error('Backdrop krem interior tidak terlihat: ' + neutralRatio);
    await cdp.click('#btn-phone');
    await cdp.click('button.phone-app-icon[data-app="peta"]');
    await cdp.click('dialog.village[open] [data-map-place="gerbang"]');
    await cdp.click('.map-tooltip-go[data-fast-travel="gerbang"]');
    await cdp.waitFor("document.getElementById('btn-owner-decor')?.classList.contains('hidden') && document.getElementById('phone-overlay')?.classList.contains('hidden')", 'keluar Rumah Juragan', 15_000);
    await sleep(800);
    await sampleCanvasNonBlack(cdp);
    console.log('      ✓ Diorama Rumah Juragan OK (backdrop=' + neutralRatio.toFixed(2) + ', glError=' + ownerCanvas.glError + ')');

    // --- CHECK 4: Simpan & Muat Ulang Save (FINAL-03) ---
    console.log('[6/6] Uji simpan, muat ulang save lengkap, & lanjutkan ke gameplay...');
    // Tunggu streaming aset ketika simulasi masih aktif; pause/modal dapat menahan
    // antrean loader sehingga menunggu stabil di dalam modal tidak mencerminkan gameplay.
    await waitForAssets();
    // A synthetic warning exercises the real notification center and banner timer,
    // without waiting for a specific in-game event (e.g. Laundry closing).
    const pauseWarning = 'E2E banner pause';
    await cdp.eval(`window.dispatchEvent(new ErrorEvent('error', { message: ${JSON.stringify(pauseWarning)} }))`);
    await cdp.waitFor(`document.querySelector('#notif-banner:not(.hidden)')?.textContent.includes(${JSON.stringify(pauseWarning)})`, 'banner peringatan aktif', 15_000);
    await cdp.click('#btn-settings', 'Menu Pause');
    await cdp.waitFor(`getComputedStyle(document.getElementById('notif-banner')).display === 'none'
      && getComputedStyle(document.getElementById('toast-container')).display === 'none'`, 'notifikasi tidak menutupi pause');
    await cdp.waitFor("document.getElementById('notif-banner')?.classList.contains('hidden')", 'banner kedaluwarsa selama pause', 10_000);
    // Error-event handler membatasi toast peringatan 5 dtk; banner hilang dalam 2,8 dtk,
    // jadi beri jeda agar peringatan kedua benar-benar diteruskan ke pusat notifikasi.
    await sleep(2800);
    // A warning arriving while paused must also remain invisible and expire.
    const pausedWarning = 'E2E banner baru saat pause';
    await cdp.eval(`window.dispatchEvent(new ErrorEvent('error', { message: ${JSON.stringify(pausedWarning)} }))`);
    await cdp.waitFor(`document.querySelector('#notif-banner:not(.hidden)')?.textContent.includes(${JSON.stringify(pausedWarning)})`, 'banner baru saat pause');
    if (await cdp.eval("getComputedStyle(document.getElementById('notif-banner')).display !== 'none'")) {
      throw new Error('Banner baru menutupi menu Pause');
    }
    await cdp.waitFor("document.getElementById('notif-banner')?.classList.contains('hidden')", 'banner baru kedaluwarsa selama pause', 10_000);
    await cdp.click('#btn-pause-resume', 'Lanjutkan Main');
    if (await cdp.eval("getComputedStyle(document.getElementById('notif-banner')).display !== 'none'")) {
      throw new Error('Banner kedaluwarsa muncul kembali setelah resume');
    }
    await cdp.waitFor("document.querySelector('#btn-phone[data-unread-notice]') && !document.querySelector('#hud-notif-history')", 'penanda penting hanya di HP');
    await cdp.click('#btn-phone', 'Buka HP untuk membaca riwayat');
    await cdp.click('[data-app="notices"]', 'Buka Notifikasi');
    await cdp.waitFor(`document.querySelector('#phone-screen-body')?.textContent.includes(${JSON.stringify(pausedWarning)}) && !document.querySelector('#btn-phone[data-unread-notice]')`, 'riwayat dibaca dan penanda hilang');
    await cdp.click('#phone-nav-close', 'Tutup HP setelah baca');
    console.log('      ✓ Riwayat hanya di HP, penanda dan timer pause berfungsi');
    await cdp.click('#btn-settings', 'Menu Pause');
    const pauseFits = await cdp.eval(`(() => {
      const card = document.querySelector('.pause-card');
      return card.scrollHeight <= card.clientHeight && card.scrollWidth <= card.clientWidth
        && [...card.querySelectorAll('button:not(.hidden)')].every(button => {
          const r = button.getBoundingClientRect();
          return r.height >= 44 && r.width >= 44
            && button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        });
    })()`);
    if (!pauseFits) throw new Error('Menu jeda terpotong atau tombol tidak bisa disentuh');
    const muteState = "document.getElementById('btn-pause-mute').getAttribute('aria-pressed')";
    const muted = await cdp.eval(muteState);
    await cdp.click('#btn-pause-mute', 'Ubah suara');
    if (await cdp.eval(muteState) === muted) throw new Error('Status suara tidak berubah');
    await cdp.click('#btn-pause-mute', 'Kembalikan suara');
    if (await cdp.eval(muteState) !== muted) throw new Error('Status suara tidak kembali');
    await cdp.click('#btn-pause-save', 'Simpan Game');
    await cdp.waitFor("!document.getElementById('modal-backdrop')?.classList.contains('hidden')", 'modal pengaturan save');
    await cdp.click('#modal-close', 'Tutup pengaturan save');
    if (await cdp.eval("!document.getElementById('pause-overlay')?.classList.contains('hidden')")) {
      await cdp.click('#btn-pause-resume', 'Lanjutkan Main');
    }
    await cdp.waitFor("document.getElementById('pause-overlay')?.classList.contains('hidden') && document.getElementById('modal-backdrop')?.classList.contains('hidden')", 'simulasi aktif kembali');
    // Isi save dengan kondisi perwakilan: saldo, penghuni menunggak, furnitur, progres bab,
    // Laundry + usaha sampingan, fokus harian, & area Kos — lalu reload untuk membuktikan
    // seluruh data bisa dimuat kembali sampai benar-benar masuk gameplay.
    await waitForAssets();
    const expectedSave = await cdp.eval(`(() => {
      const raw = localStorage.getItem(${JSON.stringify(SAVE_KEY)});
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const hasEnvelope = Boolean(parsed && typeof parsed.state === 'string');
      const st = hasEnvelope ? JSON.parse(parsed.state) : parsed;
      if (!st || !Array.isArray(st.rooms) || st.rooms.length === 0) return { error: 'rooms kosong' };
      const day = 4;
      st.day = day;
      st.runStats = { activeSeconds: 180, bestRating: 4.25, transactions: 12, trackingSinceDay: 1 };
      st.monthlyCare = { month: 1, qualifyingDays: 3, lastDay: 3, badges: 0 };
      st.money = 1234000;
      st.ownerHouse = { house: 2, bed: 1, desk: 1, storage: 1, lounge: 1 };
      st.ownerFurniture = { nextId: 9, items: Array.from({ length: 8 }, (_, i) => ({ id: 'owned-' + (i + 1), sku: 'plant' })) };
      st.kosName = 'Kos Harmoni E2E';
      st.timeOfDay = 9.5;
      st.rooms[0].tenant = {
        id: 'tenant_e2e_1',
        name: 'Budi E2E',
        gender: 'male',
        archetype: 'karyawan',
        archetypeLabel: 'Karyawan',
        bio: 'Penghuni uji E2E',
        wishSummary: 'Kamar nyaman',
        preferredFurniture: [],
        excuse: 'Lagi kerja',
        dailyBudget: 600000,
        shirtColor: 0x3b82f6,
        pantsColor: 0x1e293b,
        skinColor: 0xf1c27d,
        hairColor: 0x1f2937,
        hasHijab: false,
        hasCap: false,
        needsAC: false,
        wifiSensitive: false,
        messiness: 0.1,
        lateChance: 0.05,
        rentStatus: 'late',
        daysStayed: 5,
        missedPayments: 2,
        agreedRent: 500000,
        pendingRent: 250000,
        nextBillDay: day,
        matchScore: 0,
        trait: 'rapi',
        satisfaction: 70,
        lastSatisfactionDelta: 0,
        depositPaid: 500000,
      };
      st.rooms[0].furniture = Object.assign({}, st.rooms[0].furniture || {}, { kasur: true, lemari: true });
      st.rooms[0].furnitureCondition = Object.assign({}, st.rooms[0].furnitureCondition || {}, { kasur: 62 });
      st.story = Object.assign({}, st.story || {}, {
        prologueSeen: true,
        claimedChapters: [1],
      });
      st.dailyTaskFocus = { day: day, focusId: 'bersih' };
      st.sideBusiness = 'laundry';
      st.laundry = Object.assign({}, st.laundry || {}, {
        customers: [],
        held: null,
        todayCustomersServed: 2,
        todayClothesWashed: 7,
        todayRevenue: 55000,
        totalRevenue: 77000,
      });
      if (!Array.isArray(st.laundry.machines) || st.laundry.machines.length === 0) {
        st.laundry.machines = [{ status: 'idle', customerId: null, customerName: '', clothesCount: 0, progress: 0 }];
      }
      const now = new Date();
      const todayKey = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
      st.retention = Object.assign({}, st.retention || {}, {
        lastSeenTimestamp: Date.now(),
        lastLoginDate: todayKey,
        loginStreak: 3,
      });
      const envelope = {
        schemaVersion: hasEnvelope && typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : 3,
        savedAt: Date.now(),
        state: JSON.stringify(st),
      };
      localStorage.setItem(${JSON.stringify(SAVE_KEY)}, JSON.stringify(envelope));
      // Saat reload, handler pagehide memanggil flushSaveNow (menulis state lama dari memori).
      // Kunci tulis SAVE_KEY sebentar supaya save perwakilan ini tidak tertimpa sebelum halaman baru dimuat.
      const origSetItem = Storage.prototype.setItem;
      const guardKey = ${JSON.stringify(SAVE_KEY)};
      Storage.prototype.setItem = function (k, v) {
        if (window.__e2eKeepInjectedSave && k === guardKey) return;
        return origSetItem.call(this, k, v);
      };
      window.__e2eKeepInjectedSave = true;
      return {
        kosName: st.kosName,
        day: st.day,
        money: st.money,
        tenantName: st.rooms[0].tenant.name,
        rentStatus: st.rooms[0].tenant.rentStatus,
        missedPayments: st.rooms[0].tenant.missedPayments,
        pendingRent: st.rooms[0].tenant.pendingRent,
        furnitureKasur: Boolean(st.rooms[0].furniture.kasur),
        furnitureLemari: Boolean(st.rooms[0].furniture.lemari),
        furnitureCondition: st.rooms[0].furnitureCondition.kasur,
        claimedChapter1: st.story.claimedChapters.includes(1),
        focusId: st.dailyTaskFocus.focusId,
        sideBusiness: st.sideBusiness,
        runStats: st.runStats,
        monthlyCare: st.monthlyCare,
        laundryRevenue: st.laundry.totalRevenue,
        totalRooms: st.rooms.length,
      };
    })()`);
    if (!expectedSave || expectedSave.error) {
      throw new Error(`Gagal menyiapkan save perwakilan: ${JSON.stringify(expectedSave)}`);
    }

    // Muat ulang sungguhan. Jangan menganggap DOM halaman sebelumnya sebagai hasil reload.
    // SwiftShader CI terutama desktop dapat butuh lebih dari 30 detik untuk boot ulang.
    const previousTimeOrigin = await cdp.eval('performance.timeOrigin');
    await cdp.reload();
    await cdp.waitFor(
      `performance.timeOrigin !== ${JSON.stringify(previousTimeOrigin)} && !window.__e2eKeepInjectedSave`,
      'dokumen baru setelah reload',
      60_000
    );
    await waitForTitle();
    // Boot berhasil bukan berarti save berhasil; pertahankan pemeriksaan Lanjutkan Main.
    const resumeTitle = await cdp.eval(`({
      label: document.getElementById('title-play-lbl')?.textContent || '',
      details: document.getElementById('title-play-sub')?.textContent || '',
      isContinue: document.getElementById('btn-play')?.classList.contains('is-continue')
    })`);
    if (!resumeTitle.isContinue || !/Lanjutkan/i.test(resumeTitle.label)) {
      throw new Error('Save tidak dikenali setelah boot ulang: ' + JSON.stringify(resumeTitle));
    }
    console.log('      ✓ Boot ulang selesai; ' + resumeTitle.details);
    const savedAfter = await cdp.eval(`(() => {
      const raw = localStorage.getItem(${JSON.stringify(SAVE_KEY)});
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const st = typeof parsed?.state === 'string' ? JSON.parse(parsed.state) : (parsed?.state ?? parsed);
      if (!st) return null;
      const t = st.rooms && st.rooms[0] ? st.rooms[0].tenant : null;
      const r0 = st.rooms && st.rooms[0] ? st.rooms[0] : null;
      return {
        kosName: st.kosName,
        day: st.day,
        money: st.money,
        tenantName: t ? t.name : null,
        rentStatus: t ? t.rentStatus : null,
        missedPayments: t ? t.missedPayments : null,
        pendingRent: t ? t.pendingRent : null,
        furnitureKasur: Boolean(r0 && r0.furniture && r0.furniture.kasur),
        furnitureLemari: Boolean(r0 && r0.furniture && r0.furniture.lemari),
        furnitureCondition: r0 && r0.furnitureCondition ? r0.furnitureCondition.kasur : null,
        claimedChapter1: Boolean(st.story && Array.isArray(st.story.claimedChapters) && st.story.claimedChapters.includes(1)),
        focusId: st.dailyTaskFocus ? st.dailyTaskFocus.focusId : null,
        sideBusiness: st.sideBusiness,
        runStats: st.runStats,
        monthlyCare: st.monthlyCare,
        laundryRevenue: st.laundry ? st.laundry.totalRevenue : null,
      };
    })()`);
    if (!savedAfter) throw new Error('Save hilang setelah reload.');
    const mismatch = [];
    const compareKeys = [
      'kosName', 'day', 'money', 'tenantName', 'rentStatus', 'missedPayments', 'pendingRent',
      'furnitureKasur', 'furnitureLemari', 'furnitureCondition', 'claimedChapter1', 'focusId',
      'sideBusiness', 'laundryRevenue', 'runStats', 'monthlyCare',
    ];
    for (const key of compareKeys) {
      if (JSON.stringify(savedAfter[key]) !== JSON.stringify(expectedSave[key])) {
        mismatch.push(key + ': ' + JSON.stringify(savedAfter[key]) + ' != ' + JSON.stringify(expectedSave[key]));
      }
    }
    if (mismatch.length > 0) {
      throw new Error('Save tidak utuh setelah reload: ' + mismatch.join('; '));
    }
    console.log(`      ✓ Save lengkap bertahan setelah reload ("${savedAfter.kosName}", Hari ${savedAfter.day}, Rp ${savedAfter.money}, penghuni ${savedAfter.tenantName} menunggak, bab 1, Laundry)`);

    // Lanjutkan Main: save harus benar-benar dimuat ke gameplay & tampil di HUD.
    const moneyDigits = String(expectedSave.money).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    await cdp.click('#btn-play', 'Lanjutkan Main');
    if (!await cdp.eval(`Boolean(document.querySelector('#zone-transition-overlay.visible .map-loading-progress'))`)) {
      throw new Error('Lanjutkan Main harus langsung menampilkan loading kos');
    }
    await waitForKos();
    const loadDeadline = Date.now() + 60_000;
    let enteredLoadedGame = false;
    while (Date.now() < loadDeadline) {
      const snap = await cdp.eval(`(() => {
        const vis = (id) => {
          const el = document.getElementById(id);
          if (!el || el.closest('.hidden')) return false;
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
        };
        return {
          inGame: Boolean(document.getElementById('start-overlay')?.classList.contains('hidden') && document.getElementById('hud-day-val')?.textContent),
          dayText: document.getElementById('hud-day-val')?.textContent || '',
          moneyText: document.getElementById('hud-money-val')?.textContent || '',
          closeModal: vis('modal-close'),
          skipGuide: vis('btn-onboarding-guide-skip'),
        };
      })()`);
      if (snap.closeModal) {
        await cdp.eval(`(() => { const el = document.getElementById('modal-close'); if (el) el.click(); })()`);
        await sleep(200);
        continue;
      }
      if (snap.skipGuide) {
        await cdp.eval(`(() => { const el = document.getElementById('btn-onboarding-guide-skip'); if (el) el.click(); })()`);
        await sleep(200);
        continue;
      }
      if (snap.inGame && snap.dayText.includes('Hari ' + expectedSave.day) && snap.moneyText.includes(moneyDigits)) {
        enteredLoadedGame = true;
        break;
      }
      await sleep(200);
    }
    if (!enteredLoadedGame) {
      throw new Error('Save tidak masuk ke gameplay setelah klik Lanjutkan Main.');
    }
    const hudAfter = await cdp.eval(`({
      dayText: document.getElementById('hud-day-val')?.textContent || '',
      moneyText: document.getElementById('hud-money-val')?.textContent || '',
      roomsText: document.getElementById('hud-rooms-val')?.textContent || '',
      zoneText: document.getElementById('hud-zone-badge')?.textContent || '',
    })`);
    if (!hudAfter.dayText.includes('Hari ' + expectedSave.day)) {
      throw new Error('HUD hari salah setelah lanjut: ' + hudAfter.dayText);
    }
    if (!hudAfter.moneyText.includes(moneyDigits)) {
      throw new Error('HUD saldo tidak cocok setelah lanjut: ' + hudAfter.moneyText);
    }
    if (!hudAfter.roomsText.includes('1/' + expectedSave.totalRooms)) {
      throw new Error('HUD kamar terisi tidak cocok setelah lanjut: ' + hudAfter.roomsText);
    }
    if (!/KosKita|Kos/i.test(hudAfter.zoneText)) {
      throw new Error('Area pemain tidak di Kos setelah lanjut: ' + hudAfter.zoneText);
    }

    // Buka HP Juragan: penghuni & tunggakan, progres bab, fokus harian, & usaha Laundry harus termuat.
    await cdp.click('#btn-phone', 'HP Juragan (setelah lanjut)');
    await cdp.waitFor(
      `!document.getElementById('phone-overlay')?.classList.contains('hidden')`,
      'HP Juragan terbuka setelah lanjut',
      10_000
    );
    await sleep(250);
    const hasPhoneGuide2 = await cdp.eval(`Boolean(document.getElementById('btn-dismiss-phone-guide'))`);
    if (hasPhoneGuide2) {
      await cdp.click('#btn-dismiss-phone-guide', 'Lewati Panduan HP');
      await sleep(150);
    }
    await cdp.click('button.phone-app-icon[data-app="rooms"]', 'Kamar Kos (lanjut)');
    await sleep(300);
    const roomsBody = await cdp.eval(`document.getElementById('phone-screen-body')?.textContent || ''`);
    if (!roomsBody.includes(expectedSave.tenantName)) {
      throw new Error('Nama penghuni tidak termuat di HP → Kamar Kos.');
    }
    if (!/Nunggak/i.test(roomsBody)) {
      throw new Error('Status menunggak tidak termuat di HP → Kamar Kos.');
    }
    await cdp.click('#phone-home-bar', 'Beranda HP');
    await sleep(200);
    await cdp.click('button.phone-app-icon[data-app="tugas"]', 'Tugas & Album (lanjut)');
    await sleep(300);
    const tugasBody = await cdp.eval(`document.getElementById('phone-screen-body')?.textContent || ''`);
    if (!/Bab 2/.test(tugasBody)) {
      throw new Error('Progres bab tidak termuat di HP → Tugas.');
    }
    if (!/Bersih & Rapi/.test(tugasBody)) {
      throw new Error('Fokus harian tidak termuat di HP → Tugas.');
    }
    if (!tugasBody.includes('Target Bulanan: Kos Nyaman') || !tugasBody.includes('3/5 hari')) {
      throw new Error('Target bulanan tidak termuat dengan benar di HP → Tugas.');
    }
    await cdp.click('#phone-home-bar', 'Beranda HP');
    await cdp.click('button.phone-app-icon[data-app="rival"]', 'Prestasi & Rival (lanjut)');
    await cdp.click('[data-rival-tab="cerita"]', 'Cerita & Statistik');
    const statsBody = await cdp.eval(`document.getElementById('phone-screen-body')?.textContent || ''`);
    if (!statsBody.includes('Statistik Cabang') || !statsBody.includes('12 transaksi') || !statsBody.includes('4.25')) {
      throw new Error('Statistik Phase 7 tidak termuat di HP → Rival.');
    }
    await cdp.click('#phone-home-bar', 'Beranda HP');
    await sleep(200);
    await cdp.click('button.phone-app-icon[data-app="usaha"]', 'Usaha Saya (lanjut)');
    await sleep(300);
    const usahaBody = await cdp.eval(`document.getElementById('phone-screen-body')?.textContent || ''`);
    if (!/Laundry/.test(usahaBody)) {
      throw new Error('Usaha sampingan Laundry tidak termuat di HP → Usaha Saya.');
    }
    await cdp.click('#phone-nav-close', 'Tutup HP Juragan');
    await cdp.waitFor(
      `document.getElementById('phone-overlay')?.classList.contains('hidden')`,
      'HP Juragan tertutup',
      5_000
    );
    console.log(`      ✓ Lanjut Main masuk gameplay (${hudAfter.dayText}, ${hudAfter.moneyText}, kamar ${hudAfter.roomsText}, ${hudAfter.zoneText}) & HP memuat penghuni/tunggakan, Bab 2, fokus, Laundry`);

    await waitForAssets();
    // Real-game decor UI: compact default, progressive disclosure and existing history.
    await cdp.click('#btn-phone', 'HP untuk dekor rumah');
    await cdp.click('button.phone-app-icon[data-app="peta"]', 'Peta Kos');
    await cdp.click('dialog.village[open] [data-map-place="rumah_juragan"]', 'Pin Rumah Juragan');
    await cdp.click('[data-map-owner-room]', 'Masuk Rumah Juragan');
    await cdp.waitFor("!document.getElementById('btn-owner-decor')?.classList.contains('hidden')", 'Dekor tersedia', 30_000);
    await cdp.waitFor("!document.getElementById('zone-transition-overlay')?.classList.contains('visible') && Number(getComputedStyle(document.getElementById('zone-transition-overlay')).opacity) === 0", 'Transisi rumah selesai', 30_000);
    await sleep(400);
    await cdp.click('#btn-owner-decor', 'Buka dekor');
    await cdp.waitFor("document.querySelector('.decor-ui')", 'Editor dekor terbuka');
    const decorDefault = await cdp.eval(`(() => {
      const ui = document.querySelector('.decor-ui');
      return ui.querySelector('.decor-inventory').hidden &&
        ui.querySelector('.decor-options').hidden && ui.querySelector('.decor-selection').hidden &&
        ui.querySelector('.decor-shop').hidden && ui.querySelector('.decor-confirm').hidden &&
        ui.querySelector('.decor-dock .decor-renovate').getClientRects().length > 0 &&
        ui.querySelector('.decor-style').getClientRects().length > 0 &&
        [...ui.querySelectorAll('button')].filter(b => b.getClientRects().length).length === 13;
    })()`);
    if (!decorDefault) throw new Error('Dekor: kontrol lanjutan harus disembunyikan saat masuk.');
    await cdp.click('.decor-style', 'Buka gaya rumah');
    await cdp.click('.hs-content button', 'Coba Japandi');
    await cdp.waitFor("document.querySelector('.hs-content button').getAttribute('aria-pressed') === 'true'", 'Tema aktif');
    await cdp.click('.hs-head > button', 'Tutup gaya');
    await cdp.click('.decor-views button:nth-child(2)', 'Denah dari atas');
    await cdp.waitFor("document.querySelector('.decor-views button:nth-child(2)').getAttribute('aria-pressed') === 'true'", 'Denah aktif');
    await cdp.click('.decor-views button:first-child', 'Kembali ke 3D');
    await cdp.click('.decor-shop-toggle', 'Toko dari dekor');
    const regular = Object.keys(OWNER_FURNITURE_CATALOG).filter(id => !isSpecial(id)).sort();
    await cdp.waitFor(`(() => {
      const cards = [...document.querySelectorAll('.ds-card')].map(card => card.dataset.product).sort();
      const tabs = [...document.querySelectorAll('.ds-tabs button')].map(tab => tab.textContent);
      const rooms = [...document.querySelectorAll('.ds-tabs .ds-more optgroup[label="Ruangan"] option')].map(option => option.value);
      return JSON.stringify(cards) === ${JSON.stringify(JSON.stringify(regular))} &&
        tabs.join('|') === 'Semua|Furnitur|Dekorasi|Elektronik|Dinding' &&
        ${JSON.stringify(Object.keys(ROOM_MENUS))}.every(room => rooms.includes(room));
    })()`, 'Katalog lengkap dan menu ruangan');
    const balanceBefore = await cdp.eval("document.querySelector('.ds-balance').textContent");
    await cdp.click('.ds-detail .ds-primary', 'Coba bean bag');
    await cdp.waitFor("document.querySelector('.decor-trying .decor-item-name')?.textContent.includes('Bean bag')", 'Pratinjau aktif', 15000);
    await cdp.click('[aria-label="Batal mencoba"]', 'Batal mencoba');
    await cdp.waitFor("!document.querySelector('.decor-shop').hidden", 'Kembali ke toko');
    if (balanceBefore !== await cdp.eval("document.querySelector('.ds-balance').textContent")) throw new Error('Uji coba mengubah saldo');
    await cdp.click('.ds-back', 'Kembali ke dekor');
    await cdp.click('.decor-catalog-toggle', 'Buka katalog');
    await cdp.waitFor("!document.querySelector('.decor-inventory').hidden", 'Katalog terbuka');
    const cardsReady = await cdp.eval(`(() => {
      const panel = document.querySelector('.decor-inventory');
      const cards = [...panel.querySelectorAll('.decor-furniture-card')];
      return !panel.querySelector('select') && cards.length >= 6 &&
        cards.every(card => {
          const thumbnail = card.querySelector('.decor-card-thumbnail');
          return thumbnail && getComputedStyle(thumbnail).backgroundImage !== 'none';
        });
    })()`);
    if (!cardsReady) throw new Error('Dekor: katalog harus memakai kartu dengan thumbnail, tanpa dropdown.');
    await cdp.click('.decor-furniture-card[data-piece="chair"]', 'Pilih kartu kursi');
    await cdp.waitFor("document.querySelector('.decor-inventory').hidden && !document.querySelector('.decor-selection').hidden", 'Aksi kursi muncul');
    await cdp.click('[aria-label="Putar 90°"]', 'Putar kursi');
    await cdp.waitFor("!document.querySelector('[aria-label=Urungkan]').disabled", 'Undo aktif');
    await cdp.click('.decor-renovate', 'Renovasi dengan dekor belum disimpan');
    await cdp.waitFor("!document.querySelector('.decor-confirm').hidden", 'Konfirmasi simpan dekor');
    await cdp.click('.decor-confirm button:first-of-type', 'Kembali mengedit');
    await cdp.waitFor("document.querySelector('.decor-confirm').hidden && !document.querySelector('[aria-label=Urungkan]').disabled", 'Perubahan masih bisa diurungkan');
    await cdp.click('[aria-label="Urungkan"]', 'Undo dekor');
    await cdp.click('[aria-label="Ulangi"]', 'Redo dekor');
    await cdp.click('[aria-label="Urungkan"]', 'Kembalikan tata letak');
    await cdp.click('[aria-label="Opsi dekorasi"]', 'Buka opsi');
    await cdp.waitFor("!document.querySelector('.decor-options').hidden", 'Opsi terbuka');
    await cdp.click('.decor-catalog-toggle', 'Buka gudang dari opsi');
    await cdp.waitFor("document.querySelector('.decor-options').hidden && !document.querySelector('.decor-inventory').hidden", 'Panel tidak bertumpuk');
    await cdp.click('.decor-catalog-tabs button:nth-child(2)', 'Tab Gudang');
    const swipe = await cdp.eval(`(() => {
      const strip = document.querySelector('.decor-card-strip');
      const r = strip.getBoundingClientRect();
      return { x: Math.round(r.left + r.width * .75), y: Math.round(r.top + r.height * .45),
        count: strip.querySelectorAll('.decor-furniture-card').length, overflow: strip.scrollWidth > strip.clientWidth };
    })()`);
    if (swipe.count !== 8 || !swipe.overflow) throw new Error('Dekor: kartu gudang tidak bisa digeser.');
    if (viewportArg === 'landscape') {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: swipe.x, y: swipe.y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: swipe.x - 120, y: swipe.y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.waitFor("document.querySelector('.decor-card-strip').scrollLeft > 20 && !document.querySelector('.decor-inventory').hidden", 'Swipe katalog tanpa memasang barang');
    }
    await cdp.click('.decor-furniture-card[data-piece="owned-1"]', 'Pasang tanaman dari kartu');
    await cdp.waitFor("document.querySelector('.decor-inventory').hidden && !document.querySelector('.decor-selection').hidden", 'Barang dari gudang terpasang');
    await cdp.click('[aria-label="Ke gudang"]', 'Kembalikan tanaman');
    await cdp.click('.decor-catalog-toggle', 'Buka lagi gudang');
    await cdp.waitFor("document.querySelectorAll('.decor-furniture-card').length === 8", 'Gudang kembali delapan barang');
    await cdp.click('.decor-catalog-header > button', 'Tutup kartu');
    await cdp.waitFor("document.querySelector('.decor-inventory').hidden", 'Katalog tertutup');
    await cdp.click('[aria-label="Batal"]', 'Keluar dekor');
    await cdp.waitFor("!document.querySelector('.decor-ui') && !document.body.classList.contains('decor-open')", 'HUD pulih');
    await cdp.click('#btn-owner-decor', 'Buka ulang dekor');
    if (viewportArg === 'landscape') {
      await cdp.click('.decor-views button:nth-child(2)', 'Denah rumah yang diperluas');
      await cdp.click('.decor-catalog-toggle', 'Perabot untuk partisi');
      await cdp.click('.decor-partition-tab', 'Tab partisi');
      await cdp.click('[aria-label="Pasang Tembok 1 m"]', 'Pilih tembok pendek');
      const point = await cdp.eval(`(() => {
        const r = document.querySelector('.decor-ui').getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height * .33 };
      })()`);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.waitFor("document.querySelector('.decor-selection button[aria-pressed=false]') && !document.querySelector('.decor-save').disabled", 'Partisi di belakang rumah');
      await cdp.click('[aria-label="Putar 90°"]', 'Putar partisi');
      await cdp.click('[aria-label="Bongkar"]', 'Bongkar partisi');
      await cdp.click('[aria-label="Urungkan"]', 'Pulihkan partisi');
      await cdp.waitFor("!document.querySelector('.decor-save').disabled", 'Sekat dapat disimpan');
    }
    await cdp.click('.decor-save', 'Simpan dekor');
    await cdp.waitFor("!document.querySelector('.decor-ui')", 'Simpan dekor selesai');
    await cdp.click('#btn-owner-decor', 'Dekor untuk renovasi');
    if (viewportArg === 'landscape') {
      await cdp.click('.decor-catalog-toggle', 'Periksa partisi tersimpan');
      await cdp.click('.decor-furniture-card[data-piece="partition-short-1"]', 'Pilih partisi tersimpan');
      const saved = await cdp.eval(`(() => {
        const raw = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}));
        return (typeof raw.state === 'string' ? JSON.parse(raw.state) : raw).ownerDecor?.['partition-short-1'];
      })()`);
      if (!saved || saved.z >= -2.7 || saved.turn !== 1) throw new Error('Dekor: letak atau rotasi partisi belakang salah.');
    }
    await cdp.click('.decor-renovate', 'Renovasi rumah dari dekor');
    await cdp.waitFor("!document.querySelector('.decor-ui') && !document.body.classList.contains('decor-open') && document.getElementById('owner-house-upgrade-house')", 'Menu perluasan tanpa editor bertumpuk');
    await cdp.click('#owner-house-close', 'Tutup renovasi');
    await cdp.waitFor("document.getElementById('modal-backdrop').classList.contains('hidden')", 'Kembali ke rumah');
    console.log('      ✓ Dekor rumah: kartu bergambar, swipe, pasang/simpan gudang, putar, undo/redo, batal dan simpan.');

    await checkBrowser();
  } catch (err) {
    if (cdp) {
      try {
        const diag = await cdp.eval(`(() => {
          let save;
          try {
            const raw = localStorage.getItem(${JSON.stringify(SAVE_KEY)});
            const parsed = raw ? JSON.parse(raw) : null;
            const st = typeof parsed?.state === 'string' ? JSON.parse(parsed.state) : parsed;
            save = st ? { day: st.day, kosName: st.kosName, money: st.money } : null;
          } catch { save = 'invalid JSON'; }
          return {
            url: location.href, readyState: document.readyState,
            timeOrigin: performance.timeOrigin,
            stillOldDocument: Boolean(window.__e2eKeepInjectedSave),
            canvas: Boolean(document.querySelector('#game-container canvas')),
            titleVisible: !document.getElementById('start-overlay')?.classList.contains('hidden'),
            playLabel: document.getElementById('title-play-lbl')?.textContent,
            titleDetails: document.getElementById('title-play-sub')?.textContent,
            save,
            modalTitle: document.getElementById('modal-title')?.textContent,
            modalBody: (document.getElementById('modal-body')?.textContent || '').slice(0, 200),
            toast: document.getElementById('toast-container')?.textContent?.slice(0, 200),
          };
        })()`, SHUTDOWN_MS, 'diagnostik DOM');
        console.error('DOM diagnostics:', diag);
      } catch {
        // ignore diagnostic errors
      }
    }
    if (pageErrors.length > 0) console.error('Captured pageErrors:', pageErrors);
    if (consoleErrors.length > 0) console.error('Captured consoleErrors:', consoleErrors);
    throw new Error(`[${stage}] ${err.message ?? err}`, { cause: err });
  } finally {
    cdp?.close();
    await Promise.all([stopChild(chromeProc), stopChild(previewProc)]);
    console.log(`[${stage}] durasi ${((performance.now() - started) / 1000).toFixed(1)} s`);
    try {
      rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run().catch((err) => {
  console.error('\n❌ E2E SMOKE SUITE GAGAL:', err instanceof Error ? err.message : err);
  process.exit(1);
});
