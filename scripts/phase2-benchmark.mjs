// npm run test:e2e -- --benchmark [--soak-minutes=30]
// Instrument only this local Vite server. No global game handle in production.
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
  const render = game.renderScene.bind(game);
  game.renderScene = () => { render(); window.framesDrawn++; };
  return game.state.rooms.filter(room => room.tenant).length;
}

async function sample(cdp, cycle) {
  await cdp.send('HeapProfiler.collectGarbage');
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  const stats = await cdp.eval(`(async () => {
    const start = performance.now(), before = framesDrawn;
    await new Promise(resolve => setTimeout(resolve, 3000));
    return { frames: framesDrawn - before, ms: performance.now() - start, ...qaGame.renderer.info.memory };
  })()`);
  assert.ok(stats.frames > 0, 'Render berhenti');
  console.log({ cycle, fps: +(1000 * stats.frames / stats.ms).toFixed(2), heapMiB: +(usedSize / 1048576).toFixed(1), ...stats });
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
      await sample(cdp, cycle);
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
    await sample(cdp, 'restored');
    await cdp.eval('clearInterval(dismissMilestones)');
    assert.equal(await cdp.eval('qaGame.renderer.getContext().getError()'), 0);
  } finally {
    await server.close();
  }
}
