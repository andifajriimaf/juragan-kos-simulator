// npm run test:e2e -- --benchmark [--soak-minutes=30]
// Instrument only this local Vite server. No global game handle in production.
// E-37/E-38: setelah soak, sampel heap/geometri/tekstur & delta frame dianalisis
// di halaman memakai modul murni `soakAudit.ts` & `fpsStability.ts`.
import { createServer } from 'vite';
import assert from 'node:assert/strict';

async function prepare() {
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
  game.unlockAllForTesting('all-full');
  document.querySelector('#start-overlay').classList.add('hidden');
  game.started = true;
  // Tutup modal pencapaian yang menjeda render di HP saat semua kamar penuh.
  window.dismissMilestones = setInterval(() => { if (game.modalOpen) game.closeModal(); }, 250);
  game.isMobileDevice = true;
  game.applyGraphicsPreset('hemat', false);
  window.framesDrawn = 0;
  window.__fpsProbe = null;
  const render = game.renderScene.bind(game);
  game.renderScene = () => {
    render();
    window.framesDrawn++;
    const probe = window.__fpsProbe;
    if (probe) {
      const now = performance.now();
      const dt = now - probe.last;
      probe.last = now;
      if (dt > 0 && dt <= 10000 && probe.deltas.length < 4000) probe.deltas.push(dt);
    }
  };
  return game.state.rooms.filter(room => room.tenant).length;
}

async function sample(cdp, cycle) {
  await cdp.send('HeapProfiler.collectGarbage');
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  const stats = await cdp.eval(`(async () => {
    window.__fpsProbe = { last: performance.now(), deltas: [] };
    const start = performance.now(), before = framesDrawn;
    await new Promise(resolve => setTimeout(resolve, 3000));
    const probe = window.__fpsProbe;
    window.__fpsProbe = null;
    return { frames: framesDrawn - before, ms: performance.now() - start, ...qaGame.renderer.info.memory, deltas: probe ? probe.deltas : [] };
  })()`);
  assert.ok(stats.frames > 0, 'Render berhenti');
  const fps = +(1000 * stats.frames / stats.ms).toFixed(2);
  const { deltas, ...renderMemory } = stats;
  console.log({ cycle, fps, heapMiB: +(usedSize / 1048576).toFixed(1), ...renderMemory });
  return {
    fps,
    heapMb: usedSize / 1048576,
    geometries: Number(renderMemory.geometries) || 0,
    textures: Number(renderMemory.textures) || 0,
    deltas: Array.isArray(deltas) ? deltas : [],
  };
}

export async function benchmark(cdp) {
  const minutes = Number(process.argv.find(s => s.startsWith('--soak-minutes='))?.split('=')[1] ?? 0);
  assert.ok(Number.isFinite(minutes) && minutes >= 0 && minutes <= 60);
  const server = await createServer({
    configFile: false,
    define: { __GIT_BRANCH__: '"qa"', __GIT_VERSION__: '"benchmark"' },
    server: { host: '127.0.0.1', port: 0, hmr: false, open: false },
    plugins: [{
      name: 'phase2-local-test', enforce: 'pre',
      transform(code, id) {
        if (id.endsWith('/src/main.ts')) return code.replaceAll('new JuraganKosGame();', 'window.qaGame = new JuraganKosGame();');
      },
    }],
  });
  try {
    await server.listen();
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 480, height: 270, deviceScaleFactor: 1, mobile: true });
    await cdp.navigate(`http://127.0.0.1:${server.httpServer.address().port}/?seed=42`);
    await cdp.waitFor('!!window.qaGame', 'boot', 90000);
    const result = await cdp.eval(`(${prepare})().catch(e => e.stack)`);
    assert.equal(result, 12);
    console.log('12 penghuni + 2 GLB OK');
    await cdp.waitFor('framesDrawn > 1', 'render kos', 60000);
    const startedAt = Date.now();
    const soakSamples = [];
    const frameDeltas = [];
    const pushSample = (payload, includeFrames) => {
      soakSamples.push({
        elapsedMin: +((Date.now() - startedAt) / 60000).toFixed(3),
        heapMb: +payload.heapMb.toFixed(2),
        geometries: payload.geometries,
        textures: payload.textures,
        fps: payload.fps,
      });
      if (includeFrames) {
        for (const d of payload.deltas) {
          if (frameDeltas.length < 20000) frameDeltas.push(d);
        }
      }
    };
    const deadline = Date.now() + minutes * 60000;
    for (let cycle = 1; cycle <= 2 || Date.now() < deadline; cycle++) {
      for (const zone of ['market', 'left_lot', 'kos']) {
        await cdp.eval(`qaGame.transitionToZone('${zone}')`);
        await cdp.waitFor(`qaGame.activeZone === '${zone}' && !qaGame.zoneTransitioning`, zone, 90000);
        console.log(cycle, zone);
      }
      assert.ok(await cdp.eval(`(() => {
        for (const zone of ['market','left_lot']) qaGame.sideZoneDisposer.touch(zone, Date.now() - 3600000);
        qaGame.maybeDisposeIdleSideZones(6);
        return !qaGame.leftLotZone && !qaGame.marketZone;
      })()`), 'Zona belum dilepas');
      pushSample(await sample(cdp, cycle), true);
    }
    await cdp.eval(`window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))`);
    const paused = await cdp.eval('framesDrawn');
    await cdp.eval('new Promise(r => setTimeout(r, 400))');
    assert.equal(await cdp.eval('framesDrawn'), paused);
    await cdp.eval(`window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))`);
    await cdp.waitFor('framesDrawn > ' + paused, 'resume');
    await cdp.eval("window.ext = qaGame.renderer.getContext().getExtension('WEBGL_lose_context'); ext.loseContext()");
    await cdp.waitFor('qaGame.contextLost', 'context lost');
    await cdp.eval('ext.restoreContext()');
    await cdp.waitFor('!qaGame.contextLost', 'context restored', 60000);
    pushSample(await sample(cdp, 'restored'), false);
    await cdp.eval('clearInterval(dismissMilestones)');
    assert.equal(await cdp.eval('qaGame.renderer.getContext().getError()'), 0);

    // E-37: analisis kebocoran memori dari seluruh sampel soak (30–60 menit).
    const soak = await cdp.eval(`(async () => {
      const mod = await import('/src/game/core/soakAudit.ts');
      return mod.analyzeSoakSamples(${JSON.stringify(soakSamples)});
    })()`);
    console.log('🧠', soak.summary);
    console.log('   ', soak.advice);
    for (const issue of soak.issues) console.error('   ⚠', issue);
    assert.equal(soak.leaked, false, 'Dugaan kebocoran memori: ' + soak.issues.join('; '));

    // E-38: analisis stabilitas FPS (rata-rata, 1% low, p95, jank) dari delta frame.
    const fps = await cdp.eval(`(async () => {
      const mod = await import('/src/game/core/fpsStability.ts');
      return mod.analyzeFrameTimes(${JSON.stringify(frameDeltas)});
    })()`);
    console.log('🎮', fps.summary);
    console.log('   ', fps.advice);
    for (const issue of fps.issues) console.warn('   ⚠', issue);
    assert.ok(fps.frames > 0, 'Sampel delta frame kosong');
  } finally {
    await server.close();
  }
}
