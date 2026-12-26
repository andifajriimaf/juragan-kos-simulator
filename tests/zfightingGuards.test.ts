import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GardenPlotBuilder } from '../src/world/sideZone/gardenPlotBuilder.ts';

test('main PerspectiveCamera keeps near >= 0.35 for mobile depth-buffer precision', () => {
  const src = fs.readFileSync(path.resolve('src/main.ts'), 'utf8');
  const m = src.match(/new THREE\.PerspectiveCamera\(\s*[\d.]+,\s*[^,]+,\s*([\d.]+),\s*([\d.]+)\s*\)/);
  assert.ok(m, 'PerspectiveCamera constructor call must exist in src/main.ts');
  const near = Number(m[1]);
  const far = Number(m[2]);
  assert.ok(near >= 0.35, `camera.near (${near}) must be >= 0.35 to prevent mobile z-fighting`);
  assert.ok(far / near <= 700, `camera far/near ratio (${far / near}) should stay <= 700`);
});

test('GardenPlotBuilder natural soil sits above the ground and locked plots are not rendered', () => {
  const builder = new GardenPlotBuilder();
  try {
    const soil = builder.group.children.find(o => o instanceof THREE.InstancedMesh && o.count === 6);
    assert.ok(soil instanceof THREE.InstancedMesh, 'one compact batch contains the six starting plots');
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    for (let i = 0; i < soil.count; i++) {
      soil.getMatrixAt(i, matrix);
      position.setFromMatrixPosition(matrix);
      assert.ok(position.y >= 0.025, 'tilled soil should sit above the grass plane, not coplanar');
    }
    assert.equal(builder.interactables.filter(o => o.visible).length, 7, 'six plots plus next upgrade');
    assert.equal(builder.colliders.length, 0, 'natural ground remains walkable');
  } finally { builder.dispose(); }
});

test('zebra cross & road center markings stay above asphalt road and win polygonOffset', () => {
  const src = fs.readFileSync(path.resolve('src/world/environmentBuilder.ts'), 'utf8');

  const roadMatMatch = src.match(/host\.roadMat\s*=\s*new THREE\.MeshStandardMaterial\(\{([\s\S]*?)\}\);/);
  assert.ok(roadMatMatch, 'host.roadMat definition must exist in environmentBuilder.ts');
  assert.ok(
    !/polygonOffsetFactor\s*:\s*-/.test(roadMatMatch[1]),
    'roadMat must NOT use negative polygonOffsetFactor (it pulls asphalt over zebra cross when pitching down)'
  );

  const roadYMatch = src.match(/road\.position\.set\(\s*[^,]+,\s*([\d.]+),/);
  const stripeYMatch = src.match(/stripe\.position\.set\(\s*[^,]+,\s*([\d.]+),/);
  const zbarYMatch = src.match(/zbar\.position\.set\(\s*[^,]+,\s*([\d.]+),/);
  assert.ok(roadYMatch && stripeYMatch && zbarYMatch, 'road, stripe, and zbar Y positions must exist');

  const roadY = Number(roadYMatch[1]);
  const stripeY = Number(stripeYMatch[1]);
  const zbarY = Number(zbarYMatch[1]);
  assert.ok(
    stripeY >= roadY + 0.014 && stripeY >= 0.03,
    `center stripe Y (${stripeY}) must clear both road (${roadY}) and highway_road.glb (~0.018)`
  );
  assert.ok(
    zbarY >= roadY + 0.016 && zbarY >= 0.032,
    `zebra cross Y (${zbarY}) must clear both road (${roadY}) and highway_road.glb (~0.018)`
  );

  assert.match(
    src,
    /stripeMat\s*=\s*host\.mat\([^)]*,\s*true\s*\)/,
    'stripeMat must opt out of matCache (mutable=true) before setting polygonOffset'
  );
  assert.match(
    src,
    /stripeMat\.polygonOffset\s*=\s*true[\s\S]*?stripeMat\.polygonOffsetFactor\s*=\s*-\d/,
    'stripeMat must use negative polygonOffsetFactor so markings win depth test at all camera angles'
  );
});
