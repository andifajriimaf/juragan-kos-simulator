import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildLakeApproachPath, LAKE_APPROACH_STONES } from '../src/world/sideZone/lakeApproachPath.ts';
import { buildLakeFishingSign } from '../src/world/sideZone/lakeCozyDock.ts';
import { DOCK_RAMP_START_X, DOCK_MIN_Z, DOCK_MAX_Z } from '../src/game/sideZone/gardenAnimState.ts';
import { GARDEN_FIELD_CELLS, GARDEN_FIELD_TILE_WIDTH, GARDEN_FIELD_TILE_DEPTH } from '../src/game/sideZone/gardenField.ts';
import { disposeObject3D } from '../src/world/disposeObject.ts';

test('lake approach is a single static draw call, with stones outside crop plots and ramp', () => {
  const path = buildLakeApproachPath();
  assert.equal(path.count, LAKE_APPROACH_STONES.length);
  assert.equal(path.castShadow,false);
  assert.ok(path.instanceColor);
  assert.equal(path.geometry.getAttribute('position').count / 3,80);
  const matrix = new THREE.Matrix4();
  path.geometry.computeBoundingBox();
  assert.ok(path.geometry.boundingBox);
  for(let i=0;i<path.count;i++) {
    path.getMatrixAt(i,matrix);
    const bounds = path.geometry.boundingBox.clone().applyMatrix4(matrix);
    assert.ok(bounds.max.y < .09, 'flat stones');
    assert.ok(bounds.max.x <= DOCK_RAMP_START_X || bounds.min.z >= DOCK_MAX_Z || bounds.max.z <= DOCK_MIN_Z,
      'stone intersects ramp: '+i);
    for(const cell of GARDEN_FIELD_CELLS) {
      assert.ok(bounds.min.x >= cell.x+GARDEN_FIELD_TILE_WIDTH/2 || bounds.max.x <= cell.x-GARDEN_FIELD_TILE_WIDTH/2 ||
        bounds.min.z >= cell.z+GARDEN_FIELD_TILE_DEPTH/2 || bounds.max.z <= cell.z-GARDEN_FIELD_TILE_DEPTH/2,
        'stone intersects garden plot: '+i);
    }
  }
  const [x,z] = LAKE_APPROACH_STONES.at(-1) ?? [0,0];
  assert.ok(x < DOCK_RAMP_START_X && DOCK_RAMP_START_X-x < .5);
  assert.ok(z>DOCK_MIN_Z && z<DOCK_MAX_Z);
  disposeObject3D(path);
});

test('two-sided lake sign keeps both text faces in one mesh, outside ramp and walkway', () => {
  const texture = new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1);
  const sign = buildLakeFishingSign(texture);
  assert.equal(sign.children.length,2);
  const panel = sign.getObjectByName('lake_sign_two_faces');
  assert.ok(panel instanceof THREE.Mesh && panel.material instanceof THREE.MeshStandardMaterial);
  assert.equal(panel.material.map,texture);
  const normals = panel.geometry.getAttribute('normal');
  const facing = Array.from({length:normals.count},(_,i)=>normals.getX(i));
  assert.ok(facing.some(n=>n<-.99) && facing.some(n=>n>.99));
  const bounds = new THREE.Box3().setFromObject(sign);
  assert.ok(bounds.max.z < DOCK_MIN_Z);
  assert.ok(bounds.min.x > 5.05 && bounds.max.x < 6.88);
  assert.ok(sign.children.every(child=>!child.castShadow));
  let released = false;
  texture.addEventListener('dispose',()=>released=true);
  disposeObject3D(sign);
  assert.equal(released,true);
});
