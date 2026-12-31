// npm run test:e2e -- --benchmark [--soak-minutes=30]
// Instrument only this local Vite server. No global game handle in production.
// E-37/E-38: setelah soak, sampel heap/geometri/tekstur & delta frame dianalisis
// di halaman memakai modul murni `soakAudit.ts` & `fpsStability.ts`.
import { createServer } from 'vite';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { summarizeFrameWindow, transitionPlan } from './performance-validation.ts';
import { analyzeSoakSamples } from '../src/game/core/soakAudit.ts';

async function prepare(fixedClock, preset, fpsCap) {
  const game = window.qaGame;
  const { createGltfLoader } = await import('/src/world/gltfLoader.ts');
  const { disposeObject3D } = await import('/src/world/disposeObject.ts');
  for (const name of ['bu-dewi', 'warung-pecel-lele']) {
    const { scene } = await createGltfLoader().loadAsync('/models/smooth/' + name + '.glb');
    let vertices = 0;
    scene.traverse(obj => { if (obj.isMesh) vertices += obj.geometry.attributes.position.count; });
    disposeObject3D(scene);
    if (!(vertices > 0)) throw Error('GLB kosong: ' + name);
  }
  game.state.testMode = true;
  game.isMobileDevice = true;
  game.batterySaver = false;
  game.fpsCap = fpsCap;
  // The title is now lazy: build the renderer/world through the same staged
  // loader the real Start/Test Mode button uses, before filling test rooms.
  game.applyGraphicsPreset(preset, false, false);
  const title = game.titleScreenBindingsHost();
  if (!await title.prepareWorld()) throw Error('First Kos world boot failed');
  game.checkStoryMilestones = () => {}; // Jangan jeda sampel untuk dialog pembukaan blok.
  game.maybeShowRetentionWelcomeModal = () => false;
  game.startHudOnboardingTour = () => {};
  game.unlockAllForTesting('all-full');
  title.setHasExistingSave(true);
  if (fixedClock) game.timeSpeed = 0; // Isolasi alokasi perpindahan zona dari perubahan jam dan jadwal NPC.
  // Tutup modal pencapaian yang menjeda render di HP saat semua kamar penuh.
  window.dismissMilestones = setInterval(() => { if (game.modalOpen) game.closeModal(); }, 250);
  // Benchmark eksplisit memakai kualitas pilihan penguji, bukan mengubahnya diam-diam.
  game.applyGraphicsPreset(preset, false, false);
  window.framesDrawn = 0;
  window.__fpsProbe = null;
  const render = game.renderScene.bind(game);
  game.renderScene = () => {
    const probe = window.__fpsProbe;
    const start = probe ? performance.now() : 0;
    render();
    window.framesDrawn++;
    if (probe) {
      // CPU render submission time (not GPU execution time). Track program
      // growth during the sample without affecting production render loops.
      const programs = game.renderer.info.programs?.length ?? 0;
      probe.maxPrograms = Math.max(probe.maxPrograms, programs);
      if (probe.cpuMs.length < 4000) probe.cpuMs.push(performance.now() - start);
      const now = performance.now();
      const dt = probe.last === null ? 0 : now - probe.last;
      probe.last = now;
      if (dt > 0 && probe.deltas.length < 4000) probe.deltas.push(dt);
    }
  };
  title.enterGame();
  return game.state.rooms.filter(room => room.tenant).length;
}

async function sample(cdp, cycle, targetFps) {
  await cdp.send('HeapProfiler.collectGarbage');
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  const stats = await cdp.eval(`(async () => {
    const initialPrograms = qaGame.renderer.info.programs?.length ?? 0;
    window.__fpsProbe = { last: null, deltas: [], cpuMs: [], maxPrograms: initialPrograms };
    const start = performance.now(), before = framesDrawn;
    await new Promise(resolve => setTimeout(resolve, 3000));
    while (framesDrawn - before < 2 && performance.now() - start < 15000) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    const probe = window.__fpsProbe;
    window.__fpsProbe = null;
    const info = qaGame.renderer.info;
    return { frames: framesDrawn - before, ms: performance.now() - start, ...info.memory,
      drawCalls: info.render.calls, triangles: info.render.triangles,
      initialPrograms, finalPrograms: info.programs?.length ?? 0,
      maxPrograms: probe?.maxPrograms ?? initialPrograms,
      cpuMs: probe?.cpuMs ?? [], deltas: probe?.deltas ?? [] };
  })()`);
  assert.ok(stats.frames >= 2 && stats.deltas.length > 0, 'Render berhenti atau sampel frame kosong');
  const fps = +(1000 * stats.frames / stats.ms).toFixed(2);
  const { deltas, cpuMs, ...renderMemory } = stats;
  const p95 = values => {
    if (!values.length) return null;
    const sorted = [...values].sort((a, b) => a - b);
    return +sorted[Math.ceil(sorted.length * .95) - 1].toFixed(2);
  };
  const frame = summarizeFrameWindow(deltas, targetFps);
  const summary = {
    cycle, fps, heapMiB: +(usedSize / 1048576).toFixed(1), ...renderMemory,
    frameP95Ms: p95(deltas), cpuRenderP95Ms: p95(cpuMs),
    shaderProgramGrowth: renderMemory.maxPrograms - renderMemory.initialPrograms,
    frame,
  };
  console.log({ ...summary, frame: frame.summary, stallsOver10s: frame.stallsOver10s });
  return {
    summary,
    fps,
    heapMb: usedSize / 1048576,
    geometries: Number(renderMemory.geometries) || 0,
    textures: Number(renderMemory.textures) || 0,
    deltas: Array.isArray(deltas) ? deltas : [],
  };
}

export async function benchmark(cdp, androidPort, device) {
  const preset = process.argv.find(s => s.startsWith('--preset='))?.split('=')[1] ?? 'standar';
  assert.ok(['hemat', 'standar', 'tinggi'].includes(preset), 'Preset benchmark tidak valid');
  const fpsCap = Number(process.argv.find(s => s.startsWith('--fps='))?.split('=')[1] ?? 30);
  assert.ok([30, 45, 60].includes(fpsCap), 'Target FPS benchmark tidak valid');
  const validationSmoke = process.argv.includes('--validation-smoke');
  const diagnostic = validationSmoke || process.argv.includes('--diagnostic');
  const reportPath = process.argv.find(s => s.startsWith('--report='))?.slice('--report='.length);
  assert.ok(!androidPort || !validationSmoke, 'Validation-smoke adalah diagnosis software GPU; gunakan benchmark fisik reguler untuk Android.');
  console.log({ preset, fpsCap, validationSmoke, diagnostic });
  const transitionCycles = Number(process.argv.find(s => s.startsWith('--transition-cycles='))?.split('=')[1] ?? 2);
  const minutes = Number(process.argv.find(s => s.startsWith('--soak-minutes='))?.split('=')[1] ?? 0);
  const plan = transitionPlan(transitionCycles, minutes);
  const report = {
    schema: 1, status: 'running',
    revision: process.env.GITHUB_SHA ?? null,
    target: androidPort ? 'physical-android' : 'headless-software-gpu',
    deviceModel: device?.model ?? null,
    preset, fpsCap, diagnostic, plan,
    startedAt: new Date().toISOString(), initialBattery: device?.readBattery?.() ?? null,
    mapSamples: [], cycleSamples: [], transitions: [], soak: null, frame: null,
  };
  const switchZone = async (zone) => {
    const from = await cdp.eval('qaGame.activeZone');
    if (from === zone) return;
    const start = performance.now();
    await cdp.eval(`qaGame.transitionToZone('${zone}')`);
    await cdp.waitFor(`qaGame.activeZone === '${zone}' && !qaGame.zoneTransitioning`, zone, 90000);
    report.transitions.push({ from, to: zone, elapsedMs: Math.round(performance.now() - start) });
  };
  const kosAudit = process.argv.includes('--kos-audit');
  const server = await createServer({
    configFile: false,
    define: { __GIT_BRANCH__: '"qa"', __GIT_VERSION__: '"benchmark"' },
    server: { host: '127.0.0.1', port: 0, hmr: false, open: false },
    plugins: [{
      name: 'phase2-local-test', enforce: 'pre',
      transform(code, id) {
        // Freeze only the wall-clock sway during synchronous A/B frame pairs.
        if ((kosAudit || validationSmoke) && id.endsWith('/src/world/mapHorizon.ts')) {
          return code.replace('performance.now()', '(window.kosFrameTime ?? performance.now())');
        }
        if (kosAudit && id.endsWith('/src/world/sideZone/marketScenery.ts')) {
          return code.replace('if ((camera as THREE.ArrayCamera).isArrayCamera)', 'if (window.kosReference || (camera as THREE.ArrayCamera).isArrayCamera)');
        }
        if (kosAudit && id.endsWith('/src/world/KosWorld.ts')) {
          return code.replace('world.shadowVolume = new KosShadowVolume',
            'window.baselineHook = world.scene.onBeforeRender; world.shadowVolume = new KosShadowVolume');
        }
      },
    }],
  });
  try {
    await server.listen();
    const port = server.httpServer.address().port;
    if (!androidPort) {
      const gardenRegression = kosAudit || process.argv.includes('--garden-transition');
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: gardenRegression ? 844 : 480, height: gardenRegression ? 390 : 270, deviceScaleFactor: 1, mobile: true });
      if (gardenRegression) {
        await cdp.send('Network.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36' });
        await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
      }
    }
    await cdp.navigate(`http://127.0.0.1:${androidPort ? androidPort(port) : port}/?seed=42`);
    // The menu now imports the runtime lazily. Start it once in this isolated QA tab.
    await cdp.waitFor("document.querySelector('#start-overlay')?.dataset.ready === '1'", 'title', 60000);
    await cdp.eval(`(async () => {
      const game = await import('/src/main.ts');
      const save = await import('/src/game/save/saveState.ts');
      window.qaGame = game.startGame(save.loadStateDetailed());
      if (${process.argv.includes('--gameplay')}) window.qaGame.isBackgrounded = true;
      return true;
    })()`);
    report.environment = await cdp.eval(`({
      userAgent: navigator.userAgent,
      viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
    })`);
    if (androidPort) {
      assert.ok(await cdp.eval('/Android/i.test(navigator.userAgent)'), 'Target bukan Android');
      assert.ok(await cdp.eval('innerWidth > innerHeight'), 'Putar HP ke landscape');
    }
    if (process.argv.includes('--garden-transition')) {
      const { checkGardenTransition } = await import('./garden-transition-regression.mjs');
      await checkGardenTransition(cdp);
      return;
    }
    if (process.argv.includes('--gameplay')) {
      const days = Number(process.argv.find(s => s.startsWith('--days='))?.split('=')[1] ?? 1095);
      assert.ok(Number.isInteger(days) && days >= 1 && days <= 1825);
      for (const name of ['checkQuickActions', 'checkLongRun']) {
        const report = await cdp.eval(`(async () => {
          const tests = await import('/scripts/phase5-gameplay.mjs');
          return tests.${name}(qaGame, ${days});
        })().catch(e => ({error:e.stack || String(e)}))`);
        if (report.error) throw Error(report.error);
        console.log(name, report);
      }
      return;
    }
    await cdp.waitFor("document.querySelector('#start-overlay')?.dataset.ready === '1'", 'menu siap', 60000);
    assert.equal(await cdp.eval('qaGame.titleScreenBindingsHost().prepareWorld()'), true);
    await cdp.eval('qaGame.titleScreenBindingsHost().enterGame()');
    await cdp.waitFor('qaGame.started && qaGame.renderFrameToken', 'dunia 3D siap', 150000);
    const result = await cdp.eval(`(${prepare})(${process.argv.includes('--fixed-clock')}, ${JSON.stringify(preset)}, ${fpsCap}).catch(e => e.stack)`);
    assert.equal(result, 12);
    report.occupiedRooms = result;
    console.log('12 penghuni + 2 GLB OK');
    await cdp.waitFor('qaGame.started && qaGame.renderFrameToken && framesDrawn > 1', 'first Kos map ready', 180000);
    const quality = await cdp.eval('({preset: qaGame.graphicsPreset, pixelRatio: qaGame.renderer.getPixelRatio(), shadows: qaGame.renderer.shadowMap.enabled})');
    assert.equal(quality.preset, preset);
    console.log({ quality });
    report.quality = quality;
    await cdp.waitFor('framesDrawn > 1', 'render kos', 60000);
    if (kosAudit) {
      const { auditKos } = await import('./kos-audit.mjs');
      report.kos = await auditKos(cdp);
      report.status = 'passed';
      return;
    }
    if (process.argv.includes('--visual-audit')) {
      const { auditMapFrames } = await import('./map-visual-audit.mjs');
      try {
        await auditMapFrames(cdp);
      } finally {
        await cdp.eval('clearInterval(dismissMilestones)');
      }
      return;
    }
    // Optional independent per-map matrix. Do not mix these samples into the
    // same-location memory soak baseline; weather intentionally changes resources.
    if (process.argv.includes('--map-matrix') || validationSmoke) {
      const original = await cdp.eval('({weather:qaGame.state.weather, hour:qaGame.state.timeOfDay, speed:qaGame.timeSpeed})');
      try {
        await cdp.eval('qaGame.timeSpeed=0');
        for (const zone of ['kos', 'market', 'left_lot']) {
          await switchZone(zone);
          const conditions = validationSmoke ? [[12, 'sunny']] : [[12, 'sunny'], [21, 'sunny'], [12, 'rain'], [12, 'snow']];
          for (const [hour, weather] of conditions) {
            await cdp.eval(`qaGame.state.timeOfDay=${hour};qaGame.state.weather=${JSON.stringify(weather)}`);
            await cdp.eval('new Promise(r => setTimeout(r, 1000))');
            const row = await sample(cdp, `${zone}:${hour}:${weather}`, fpsCap);
            report.mapSamples.push({ zone, hour, weather, ...row.summary });
            assert.deepEqual(await cdp.eval('({preset: qaGame.graphicsPreset, pixelRatio: qaGame.renderer.getPixelRatio(), shadows: qaGame.renderer.shadowMap.enabled})'), quality);
          }
        }
        // Regression: expiration from side zone to side zone, not only from Kos.
        assert.ok(await cdp.eval(`(() => {
          qaGame.sideZoneDisposer.touch('market', Date.now() - 3600000);
          qaGame.sideZoneDisposer.touch('left_lot', Date.now() - 3600000);
          qaGame.maybeDisposeIdleSideZones(6);
          return !qaGame.marketZone && !!qaGame.leftLotZone;
        })()`), 'Inactive Pasar should be released without disposing active Danau');
      } finally {
        await cdp.eval(`Object.assign(qaGame.state,{weather:${JSON.stringify(original.weather)}, timeOfDay:${original.hour}});qaGame.timeSpeed=${original.speed}`);
        await switchZone('kos');
      }
    }
    const startedAt = performance.now();
    const soakSamples = [];
    const frameDeltas = [];
    const pushSample = (payload, includeFrames, measuredAt) => {
      soakSamples.push({
        elapsedMin: (measuredAt - startedAt) / 60000,
        heapMb: +payload.heapMb.toFixed(2),
        geometries: payload.geometries,
        textures: payload.textures,
        fps: payload.fps,
      });
      if (includeFrames) {
        for (const d of payload.deltas) {
          frameDeltas.push(d);
        }
      }
    };
    // Ukur durasi mulai dari baseline sesudah pemanasan, bukan sejak boot.
    const warmup = plan.warmupCycles;
    let deadline = 0;
    let lastMeasuredAt = 0;
    for (let cycle = 1; cycle <= warmup + plan.measuredCycles || lastMeasuredAt < deadline; cycle++) {
      for (const zone of ['market', 'left_lot', 'kos']) {
        await switchZone(zone);
        console.log(cycle, zone);
      }
      assert.ok(await cdp.eval(`(() => {
        for (const zone of ['market','left_lot']) qaGame.sideZoneDisposer.touch(zone, Date.now() - 3600000);
        qaGame.maybeDisposeIdleSideZones(6);
        qaGame.maybeDisposeIdleSideZones(6); // one inactive scene per release pass
        return !qaGame.leftLotZone && !qaGame.marketZone;
      })()`), 'Zona belum dilepas');
      const row = await sample(cdp, cycle, fpsCap);
      report.cycleSamples.push({ warmup: cycle <= warmup, ...row.summary });
      if (cycle <= warmup) continue;
      lastMeasuredAt = performance.now();
      if (!soakSamples.length) deadline = lastMeasuredAt + minutes * 60000;
      pushSample(row, true, lastMeasuredAt);
    }
    await cdp.eval(`window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))`);
    const paused = await cdp.eval('framesDrawn');
    await cdp.eval('new Promise(r => setTimeout(r, 400))');
    assert.equal(await cdp.eval('framesDrawn'), paused);
    await cdp.eval(`window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))`);
    await cdp.waitFor('framesDrawn > ' + paused, 'resume');
    // Finish the full-room pairs on the original WebGL context. Run the
    // independent context loss and recovery test on this same full lot.
    if (validationSmoke) {
      const { checkFullKos } = await import('./kos-full-room-check.mjs');
      report.fullKos = await checkFullKos(cdp);
    }
    await cdp.eval("window.ext = qaGame.renderer.getContext().getExtension('WEBGL_lose_context'); ext.loseContext()");
    await cdp.waitFor('qaGame.contextLost', 'context lost');
    await cdp.eval('ext.restoreContext()');
    await cdp.waitFor('!qaGame.contextLost', 'context restored', 60000);
    report.restored = (await sample(cdp, 'restored', fpsCap)).summary; // Konteks GPU baru tidak sebanding dengan baseline.
    await cdp.eval('clearInterval(dismissMilestones)');
    assert.deepEqual(await cdp.eval('({preset: qaGame.graphicsPreset, pixelRatio: qaGame.renderer.getPixelRatio(), shadows: qaGame.renderer.shadowMap.enabled})'), quality, 'Kualitas grafis berubah saat benchmark');
    assert.equal(await cdp.eval('qaGame.renderer.getContext().getError()'), 0);

    // E-37: analisis kebocoran memori dari seluruh sampel soak (30–60 menit).
    const soak = analyzeSoakSamples(soakSamples);
    report.soak = soak;
    console.log('🧠', soak.summary);
    console.log('   ', soak.advice);
    for (const issue of soak.issues) console.error('   ⚠', issue);
    if (minutes) assert.equal(soak.shortDuration, false, 'Durasi/sampel soak tidak cukup');
    else console.log('Soak belum diuji. Gunakan --soak-minutes=30 atau 60.');
    // Short software-rendered tests provide evidence, not a long-soak verdict.
    if (minutes || !diagnostic) assert.equal(soak.leaked, false, 'Dugaan kebocoran memori: ' + soak.issues.join('; '));

    // E-38: analisis stabilitas FPS (rata-rata, 1% low, p95, jank) dari delta frame.
    const fps = summarizeFrameWindow(frameDeltas, fpsCap);
    report.frame = fps;
    console.log('🎮', fps.summary);
    console.log('   ', fps.advice);
    for (const issue of fps.issues) console.warn('   ⚠', issue);
    assert.ok(fps.frames > 0, 'Sampel delta frame kosong');
    if (androidPort || !diagnostic) {
      assert.ok(fps.frames >= 100, 'Perlu minimal 100 frame untuk 1% low');
      assert.equal(fps.stallsOver10s, 0, 'Frame stall > 10 detik selama jendela sampling');
      assert.equal(fps.verdict, 'halus', fps.summary);
    } else {
      console.log('Diagnosis SwiftShader saja. FPS perangkat belum diuji.');
    }
    report.status = 'passed';
  } catch (error) {
    report.status = 'failed';
    report.error = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    report.finishedAt = new Date().toISOString();
    report.finalBattery = device?.readBattery?.() ?? null;
    try {
      if (reportPath) writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
    } finally {
      await server.close();
    }
  }
}
