// Run via npm run test:e2e -- --benchmark --visual-audit --fixed-clock
// Browser-only code below is serialized by CDP. Each pair is synchronous:
// identical loaded assets, camera, transforms, pose, particles and animation time.
import assert from 'node:assert/strict';

function compareFrame(eye, lookAt) {
  const game = window.qaGame;
  const renderer = game.renderer, scene = game.scene();
  const camera = game.camera.clone();
  camera.clearViewOffset();
  camera.position.set(...eye);
  camera.lookAt(...lookAt);
  camera.updateMatrixWorld();
  const gl = renderer.getContext();
  const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
  const draw = () => {
    renderer.shadowMap.needsUpdate = true;
    renderer.info.reset();
    renderer.render(scene, camera);
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const { calls, triangles } = renderer.info.render;
    if (!triangles || gl.getError() !== gl.NO_ERROR) throw Error('Empty or invalid WebGL frame');
    return { pixels, calls, triangles };
  };
  const sun = scene.children.find(obj => obj.isDirectionalLight && obj.castShadow);
  if (!sun || !renderer.shadowMap.enabled) throw Error('Visual audit requires Standar or Tinggi');
  const shadow = sun.shadow;
  const pool = game.activeZone === 'left_lot' ? game.leftLotZone.lakeLights.lights : [];
  const zero = pool.filter(light => light.intensity === 0 && !light.visible);
  // Settle camera-dependent horizon transforms before comparing the two targets.
  draw();
  const optimized = draw();
  const target = shadow.map;
  if (!target?.depthTexture) throw Error('Missing PCF target');
  // Three's default RGBA attachment with the same depth sampler and size.
  const reference = new target.constructor(target.width, target.height, { depthTexture: target.depthTexture.clone() });
  let original;
  try {
    if (reference.texture.format === target.texture.format) throw Error('Expected compact PCF attachment');
    shadow.map = reference;
    for (const light of zero) light.visible = true;
    original = draw();
  } finally {
    for (const light of zero) light.visible = false;
    shadow.map = target;
    reference.dispose();
    renderer.shadowMap.needsUpdate = true;
  }
  let changed = 0, maxDelta = 0, min = 255, max = 0;
  for (let i = 0; i < optimized.pixels.length; i += 4) {
    let delta = 0;
    for (let c = 0; c < 4; c++) {
      delta = Math.max(delta, Math.abs(original.pixels[i+c] - optimized.pixels[i+c]));
    }
    if (delta) changed++;
    maxDelta = Math.max(maxDelta, delta);
    min = Math.min(min, optimized.pixels[i+1]);
    max = Math.max(max, optimized.pixels[i+1]);
  }
  if (max === min) throw Error('Blank reference view');
  return { width, height, changed, maxDelta, zeroLights: zero.length,
    calls: optimized.calls, triangles: optimized.triangles, originalTriangles: original.triangles };
}

export async function auditMapFrames(cdp) {
  const views = [
    ['kos', 'kos', [0, 5, 11], [0, 1, 0]],
    ['market', 'pasar', [0, 3, 13], [0, 1, 5]],
    ['left_lot', 'kebun', [-7, 4, 4], [-7, 0, -3]],
    ['left_lot', 'danau', [3, 3, 1], [12, 0, -6]],
  ];
  await cdp.waitFor('qaGame.world.streetWalkers.length === 4 && qaGame.world.streetWalkers.every(w => !w.swapping)', 'empat warga siap', 60000);
  const rotation = await cdp.eval(`(${checkWalkerRelease})()`);
  console.log('Street walker resources', rotation);
  assert.equal(rotation.walkers, 4);
  assert.equal(rotation.geometryDisposals, 0);
  assert.equal(rotation.released, rotation.allocated);
  const rows = [];
  await cdp.eval('qaGame.timeSpeed = 0');
  for (const [zone, name, eye, target] of views) {
    await cdp.eval(`qaGame.activeZone !== '${zone}' && qaGame.transitionToZone('${zone}')`);
    await cdp.waitFor(`qaGame.activeZone === '${zone}' && !qaGame.zoneTransitioning`, name, 120000);
    for (const [hour, weather] of [[12,'sunny'],[21,'sunny'],[12,'rain'],[21,'rain']]) {
      const frame = await cdp.eval(`qaGame.state.timeOfDay=${hour};qaGame.state.weather='${weather}';framesDrawn`);
      await cdp.waitFor(`framesDrawn >= ${frame+3} && qaGame.state.weather === '${weather}'`, name, 60000);
      // mapHorizon samples wall time in onBeforeRender, even with the simulation paused.
      // Freeze only during these synchronous draws and restore before returning to the game.
      const row = await cdp.eval(`(() => {
        const previous = Object.getOwnPropertyDescriptor(performance, 'now');
        const now = performance.now();
        Object.defineProperty(performance, 'now', { configurable: true, value: () => now });
        try {
          return (${compareFrame})(${JSON.stringify(eye)}, ${JSON.stringify(target)});
        } finally {
          if (previous) Object.defineProperty(performance, 'now', previous);
          else delete performance.now;
        }
      })()`);
      rows.push({name, hour, weather, ...row});
      console.log('visual', JSON.stringify(rows.at(-1)));
    }
  }
  assert.equal(rows.length, 16);
  assert.ok(rows.every(r => r.changed === 0 && r.triangles === r.originalTriangles), 'Visual regression in map audit');
  assert.equal(rows.filter(r => r.zeroLights === 5).length, 2, 'Expected five inactive daytime lights in both views');
}

// Force several rotations in this isolated QA session. GPU bone textures
// belong to each clone, whereas the GLB vertex buffers are cached by model.
async function checkWalkerRelease() {
  const { world, renderer } = window.qaGame;
  const slot = world.streetWalkers[0];
  let allocated = 0, released = 0, geometryDisposals = 0;
  const geometries = new Set(), textures = new Set();
  const onGeometry = () => geometryDisposals++;
  const onTexture = () => released++;
  try {
    for (let n = 0; n < 12; n++) {
      const old = slot.rig;
      const skeletons = new Set();
      old.group.traverse(mesh => {
        if (!mesh.isSkinnedMesh) return;
        geometries.add(mesh.geometry);
        mesh.geometry.addEventListener('dispose', onGeometry);
        skeletons.add(mesh.skeleton);
      });
      if (!skeletons.size) throw Error('Missing street walker skeleton');
      for (const skeleton of skeletons) {
        if (!skeleton.boneTexture) skeleton.computeBoneTexture();
        renderer.initTexture(skeleton.boneTexture);
        textures.add(skeleton.boneTexture);
        skeleton.boneTexture.addEventListener('dispose', onTexture);
        allocated++;
      }
      world.lastWalkerRotateAt = -Infinity;
      world.rotateStreetWalker(slot, slot.rig.group.position.x);
      const deadline = performance.now() + 15000;
      while (slot.swapping && performance.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      if (slot.rig === old || old.group.parent || slot.kresekMesh.parent !== slot.rig.group) {
        throw Error('Street walker replacement failed');
      }
    }
  } finally {
    for (const geometry of geometries) geometry.removeEventListener('dispose', onGeometry);
    for (const texture of textures) texture.removeEventListener('dispose', onTexture);
  }
  return { allocated, released, geometryDisposals, walkers: world.streetWalkers.length };
}
