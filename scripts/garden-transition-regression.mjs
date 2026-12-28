// Targeted mobile regression using the actual game, portal, female rig and Pak RT rig.
// Run with npm run test:e2e -- --skip-build --benchmark --garden-transition.
import assert from 'node:assert/strict';

async function setup() {
  const game = window.qaGame;
  const THREE = await import('/node_modules/three/build/three.module.js');
  const { quaterniusChars } = await import('/src/world/QuaterniusCharacterLoader.ts');
  game.state.testMode = true;
  game.started = true;
  game.titleScreenFrozen = false;
  game.timeSpeed = 0;
  game.isMobileDevice = true;
  game.checkStoryMilestones = () => {};
  document.querySelector('#start-overlay').classList.add('hidden');
  game.state.player = { ...game.state.player, gender: 'female', useIbuKosModel: true };
  await game.world.setPlayerAppearance(game.state.player);
  const npc = await quaterniusChars.createAsync({ gender: 'male', isPakRw: true });
  npc.group.position.set(-9, 0, 4.5);
  game.world.scene.add(npc.group);
  window.__gardenNpc = npc;
  const read = (root) => {
    let face;
    root.traverse(obj => {
      if (!obj.isMesh) return;
      for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
        if (mat.name === 'Portrait' && mat.map) face = mat.map;
      }
    });
    if (!face) throw Error('Portrait texture not found');
    return face;
  };
  const faces = [read(game.world.playerRoot), read(npc.group)];
  if (faces[0] === faces[1]) throw Error('Female/NPC portrait textures were accidentally shared');
  // Sample the real GPU-uploaded face atlases, not just CPU image dimensions.
  window.__gardenFaceProbe = () => faces.map(tex => {
    const renderer = game.renderer;
    const before = renderer.getRenderTarget();
    const target = new THREE.WebGLRenderTarget(32, 32);
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 10);
    camera.position.z = 2;
    const geometry = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    scene.add(new THREE.Mesh(geometry, material));
    const pixels = new Uint8Array(32 * 32 * 4);
    try {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, 32, 32, pixels);
      let sum = 0;
      for (let i = 0; i < pixels.length; i += 4) sum += pixels[i] + pixels[i+1] + pixels[i+2];
      return { sum, width: tex.image.width, height: tex.image.height };
    } finally {
      renderer.setRenderTarget(before);
      geometry.dispose(); material.dispose(); target.dispose();
    }
  });
  window.__gardenFrames = 0;
  const render = game.renderScene.bind(game);
  game.renderScene = () => { render(); window.__gardenFrames++; };
  return window.__gardenFaceProbe();
}

export async function checkGardenTransition(cdp) {
  const baseline = await cdp.eval(`(${setup})()`);
  for (const face of baseline) {
    assert.ok(face.width > 0 && face.height > 0 && face.sum > 5000, 'portrait is dark or invalid before transition');
  }
  console.log('Female + Pak RT portrait GPU baseline:', baseline);
  async function visit(zone) {
    const start = Date.now();
    const before = await cdp.eval('window.__gardenFrames');
    const splash = await cdp.eval(`(() => {
      qaGame.transitionToZone('${zone}');
      const el = document.querySelector('.map-loading-screen');
      return { visible: !!el && !el.hidden, title: el?.querySelector('h2')?.textContent, art: el?.style.backgroundImage };
    })()`);
    assert.ok(splash.visible && splash.art.includes('url('), 'map-specific splash not activated');
    assert.ok(splash.title.includes(zone === 'left_lot' ? 'Danau & Kebun' : zone === 'market' ? 'Pasar RT 04' : 'KosKita'));
    await cdp.waitFor(`qaGame.activeZone === '${zone}' && !qaGame.zoneTransitioning && window.__gardenFrames > ${before}`, zone, 90_000);
    assert.equal(await cdp.eval('qaGame.renderer.getContext().getError()'), 0);
    assert.equal(await cdp.eval('qaGame.contextLost'), false);
    assert.equal(await cdp.eval("document.querySelector('.map-loading-screen').hidden"), true);
    assert.equal(await cdp.eval("document.querySelector('.map-loading-screen progress').value"), 100);
    assert.deepEqual(await cdp.eval('window.__gardenFaceProbe()'), baseline, 'portrait changed after zone transition');
    console.log('Zone:', zone, 'ms:', Date.now() - start, 'portrait unchanged');
  }
  await visit('left_lot');
  await visit('kos');
  // Fail AFTER reparenting: the catch/finally must release the overlay and put the player back.
  await cdp.eval(`(() => {
    const original = qaGame.leftLotZone.syncGarden;
    qaGame.leftLotZone.syncGarden = function() { this.syncGarden = original; throw Error('QA injected setup failure'); };
    qaGame.transitionToZone('left_lot');
  })()`);
  await cdp.waitFor("qaGame.activeZone === 'kos' && !qaGame.zoneTransitioning", 'portal recovery', 90_000);
  await visit('left_lot');
  await visit('market');
  await visit('kos');
  await cdp.eval('window.__gardenNpc.group.removeFromParent(); window.__gardenNpc.dispose?.()');
  console.log('PASS: female player + NPC textures, repeated portal transitions and setup-error recovery.');
}
