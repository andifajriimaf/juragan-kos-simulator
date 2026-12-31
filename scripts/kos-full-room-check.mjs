import assert from 'node:assert/strict';

// Run after timing and memory samples, in a disposable validation tab.
// Compare only the new camera batching and shadow filters. Both frames
// use the same rig palettes, stationary stall geometry, pose and light.
function pair(name, x, y, z, tx, tz) {
  const g = window.qaGame, w = g.world, scene = w.scene, r = g.renderer;
  const camera = g.camera.clone(), gl = r.getContext();
  camera.position.set(x, y, z);
  camera.lookAt(tx, 1, tz);
  camera.fov = 58;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  function check(stage) {
    const error = gl.getError();
    if (error !== gl.NO_ERROR) throw Error('WebGL ' + error + ' during ' + name + ' / ' + stage);
  }
  check('before camera change');
  const target = r.getRenderTarget();
  function draw() {
    r.setRenderTarget(null);
    r.shadowMap.needsUpdate = true;
    r.info.reset();
    r.render(scene, camera);
    check('render');
    const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    check('readPixels');
    r.setRenderTarget(target);
    const { calls, triangles } = r.info.render;
    return { calls, triangles, pixels };
  }
  draw();
  // Each skinned primitive used to get a separate palette on clone.
  // Count only those belonging to loaded character controllers.
  const palettes = new Set();
  let primitives = 0, stallRigid = 0;
  scene.traverseVisible(node => {
    if (!node.isLOD || !node.parts || !node.path || node.path.includes('/pets-')) return;
    for (const { mesh } of node.parts) {
      primitives++;
      palettes.add(mesh.skeleton);
    }
  });
  w.warungTendaGroup.traverse(node => {
    if (node.isMesh && !node.isSkinnedMesh && node.geometry.attributes.skinWeight) stallRigid++;
  });
  const restore = [];
  let before;
  try {
    scene.traverseVisible(node => {
      if (!node.isLOD || !node.parts) return;
      for (const part of node.parts) {
        const filter = part.filterShadow;
        part.filterShadow = (light, color) => {
          if (!color) filter.call(part, light, false);
        };
        restore.push(() => { delete part.filterShadow; });
      }
    });
    for (const batch of [...w.instances.building, ...w.instances.shop]) {
      for (const { mesh } of batch.sources) {
        if (mesh.isInstancedMesh || !mesh.castShadow || mesh.userData.keepMaterialOrder) continue;
        const old = mesh.userData.keepMaterialOrder;
        mesh.userData.keepMaterialOrder = true;
        restore.push(() => {
          if (old === undefined) delete mesh.userData.keepMaterialOrder;
          else mesh.userData.keepMaterialOrder = old;
        });
      }
    }
    w.warungTendaGroup.traverse(node => {
      if (!node.isMesh || !Object.hasOwn(node, 'intersectsFrustum')) return;
      const test = node.intersectsFrustum;
      delete node.intersectsFrustum;
      restore.push(() => { node.intersectsFrustum = test; });
    });
    before = draw();
  } finally {
    for (const reset of restore) reset();
  }
  const after = draw();
  let changed = 0, sum = 0;
  for (let i = 0; i < after.pixels.length; i += 4) {
    let delta = 0;
    for (let j = i; j < i + 4; j++) delta = Math.max(delta, Math.abs(before.pixels[j] - after.pixels[j]));
    if (delta) changed++;
    sum += delta;
  }
  const stats = frame => [frame.calls, frame.triangles];
  return { name, before: stats(before), after: stats(after), changed, sum, primitives, palettes: palettes.size, stallRigid, pixels: after.pixels.length / 4 };
}

export async function checkFullKos(cdp) {
  await cdp.eval(`(async () => {
    const { createDefaultUpgrades } = await import('/src/game/save/saveState.ts');
    const g = window.qaGame;
    Object.assign(g.state, { upgrades: createDefaultUpgrades(true), hasPetCat: true, hasPetDog: true,
      timeOfDay: 12, weather: 'sunny' });
    g.timeSpeed = 0;
    g.syncAndSave();
    return true;
  })()`);
  await cdp.waitFor('qaGame.world.rooms.length === 12 && qaGame.world.rooms.every(v => v.tenantRig) && qaGame.world.petCatGroup && qaGame.world.petDogGroup', '12 occupied rooms with pets', 120000);
  await cdp.waitFor('!qaGame.modalOpen', 'world ready for camera pairs', 30000);
  const rows = [];
  for (const args of [
    ['east', -10.7, 2.4, 7.25, 15, 7.25],
    ['west', 33.2, 2.4, 6.75, 7, 6.75],
    ['street', 5.25, 2.4, 21.2, 5.25, 0],
    ['gate', 0.25, 2.4, 10.2, 0.25, -2],
    ['laundry', 34, 9, 14, 27, 5],
    ['blockB', 23, 9, 12, 16, 3],
    ['turn', 20, 2.4, 18, 7, 2],
  ]) {
    const row = await cdp.eval(`(() => {
      window.kosFrameTime = performance.now();
      try {
        return (${pair})(...${JSON.stringify(args)});
      } finally {
        delete window.kosFrameTime;
      }
    })()`);
    console.log('Kos A/B', JSON.stringify(row));
    assert.ok(row.before[0] > 0 && row.after[0] > 0 && row.pixels > 0);
    assert.ok(row.after[0] <= row.before[0], 'Extra draws for ' + row.name);
    rows.push(row);
  }
  return rows;
}
