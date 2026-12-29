import assert from 'node:assert/strict';

// Both draws use the same live world, camera, loaded LOD, bones and light.
function compare(refresh, name) {
  const g = window.qaGame, r = g.renderer, scene = g.scene(), gl = r.getContext();
  const hook = scene.onBeforeRender;
  const volume = g.world.shadowVolume;
  const camera = g.camera.clone();
  if (name === 'east' || name === 'west') {
    camera.position.set(name === 'east' ? -9 : 31, 2, 8);
    camera.lookAt(name === 'east' ? 28 : 0, 1, 6);
    camera.updateMatrixWorld();
  }
  function draw() {
    r.shadowMap.needsUpdate = refresh;
    r.info.reset();
    r.render(scene, camera);
    const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL error');
    const { calls, triangles } = r.info.render;
    return { pixels, stats: [calls, triangles] };
  }
  draw();
  let reference;
  try {
    scene.onBeforeRender = window.baselineHook;
    window.kosReference = true;
    volume.active = false;
    reference = draw();
  } finally {
    window.kosReference = false;
    scene.onBeforeRender = hook;
  }
  const optimized = draw();
  let changed = 0, peak = 0, sum = 0;
  for (let i = 0; i < optimized.pixels.length; i += 4) {
    let diff = 0;
    for (let j = i; j < i + 4; j++) diff = Math.max(diff, Math.abs(optimized.pixels[j] - reference.pixels[j]));
    if (diff) changed++;
    sum += diff;
    peak = Math.max(diff, peak);
  }
  return { before: reference.stats, after: optimized.stats, changed, peak, sum, pixels: optimized.pixels.length / 4 };
}

export async function auditKos(cdp) {
  await cdp.eval(`(async () => {
    const { createDefaultUpgrades } = await import('/src/game/save/saveState.ts');
    Object.assign(qaGame.state, { upgrades: createDefaultUpgrades(true), hasPetCat: true, hasPetDog: true });
    qaGame.timeSpeed = 0;
    qaGame.syncAndSave();
    return true;
  })()`);
  await cdp.waitFor('window.baselineHook && qaGame.world.streetWalkers.length === 4 && qaGame.world.rooms.every(r=>r.tenantRig) && qaGame.world.petCatGroup && qaGame.world.petDogGroup && framesDrawn > 15', 'endgame', 120000);
  const rows = [];
  for (const [name,x,z] of [['gate',0,7],['yard',0,1],['B',16,3],['laundry',27,5],['shop',27,1],['roomA',0,-5],['roomB',14.5,-5],['street',5,18],['east',-8,7],['west',30,7],['rain',0,7]]) {
    const f = await cdp.eval(`qaGame.state.timeOfDay=${name === 'rain'?21:12};qaGame.state.weather='${name === 'rain'?'rain':'sunny'}';qaGame.controls.teleportTo(${x},.13,${z});framesDrawn`);
    await cdp.waitFor('framesDrawn >= '+(f+(name==='shop' ? 10 : 4)), name, 60000);
    const row = await cdp.eval(`(() => {
      window.kosFrameTime = performance.now();
      try {
        return ["${name}",(${compare})(true,"${name}"),(${compare})(false,"${name}")];
      } finally {
        delete window.kosFrameTime;
      }
    })()`);
    console.log(JSON.stringify(row));
    rows.push(row);
    for (const sample of row.slice(1)) {
      assert.ok(sample.before[0] && sample.after[0] && sample.pixels);
      assert.ok(sample.after[0] <= sample.before[0]);
      assert.ok(sample.after[1] <= sample.before[1]);
      assert.ok(sample.changed < sample.pixels * 0.001 && sample.sum < sample.pixels * 0.01, name);
    }
  }
  console.log('GPU resources after route', await cdp.eval('({...qaGame.renderer.info.memory})'));
  return rows;
}
