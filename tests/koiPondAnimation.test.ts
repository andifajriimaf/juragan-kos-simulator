import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  stepKoiPondAnimation,
  type KoiFishRef,
  type KoiPondAnimHost,
} from '../src/world/sideBusinessAnimSystem.ts';

function createKoi(): KoiFishRef {
  const splashGroup = new THREE.Group();
  splashGroup.visible = false;
  const splashMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 });
  const splashRing = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.34, 20), splashMaterial);
  const splashDrops = [0, 1, 2].map(() => new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), splashMaterial));
  splashGroup.add(splashRing, ...splashDrops);
  return {
    mesh: new THREE.Group(),
    radius: 0.9,
    speed: 0.5,
    phase: 0,
    jump: {
      interval: 10,
      phase: 0,
      duration: 1.35,
      height: 0.78,
      splashGroup,
      splashRing,
      splashDrops,
    },
  };
}

function createHost(koi: KoiFishRef): KoiPondAnimHost {
  return {
    kolamMewahGroup: new THREE.Group(),
    kolamMewahKoi: [koi],
    kolamMewahRipples: [],
    kolamMewahDrops: [],
  };
}

test('koi meloncat lalu membuat percikan dan cincin riak yang mengembang saat masuk air', () => {
  const koi = createKoi();
  const host = createHost(koi);
  host.kolamMewahGroup.visible = true;
  const nearPond = new THREE.Vector3(7.45, 0, 1.65);

  stepKoiPondAnimation(host, 0.675, nearPond);
  assert.ok(koi.mesh.position.y > 0.9, 'koi should rise above the water during the jump');
  assert.equal(koi.jump?.splashGroup.visible, false);

  stepKoiPondAnimation(host, 1.55, nearPond);
  assert.equal(koi.jump?.splashGroup.visible, true);
  assert.ok(koi.jump!.splashRing.scale.x > 0.22, 'entry ring should expand');
  const splashMaterial = koi.jump!.splashRing.material;
  assert.ok(splashMaterial instanceof THREE.MeshBasicMaterial);
  assert.ok(splashMaterial.opacity > 0);
  assert.ok(koi.jump!.splashDrops.every((drop) => Number.isFinite(drop.position.y)));

  stepKoiPondAnimation(host, 2.25, nearPond);
  assert.equal(koi.jump?.splashGroup.visible, false);
  assert.equal(koi.mesh.position.y, 0.255);
});

test('animasi koi tidak berjalan saat kolam tersembunyi atau pemain jauh', () => {
  const koi = createKoi();
  const host = createHost(koi);
  koi.mesh.position.set(1, 2, 3);
  host.kolamMewahGroup.visible = false;
  stepKoiPondAnimation(host, 0.675, new THREE.Vector3(7.45, 0, 1.65));
  assert.deepEqual(koi.mesh.position.toArray(), [1, 2, 3]);

  host.kolamMewahGroup.visible = true;
  stepKoiPondAnimation(host, 0.675, new THREE.Vector3(80, 0, 80));
  assert.deepEqual(koi.mesh.position.toArray(), [1, 2, 3]);
});
