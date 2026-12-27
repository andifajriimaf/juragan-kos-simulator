import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ACROSS_LAMP_XS,
  ACROSS_LAMP_Z,
  buildStreetLamps,
  KOS_SIDE_LAMP_XS,
  KOS_SIDE_LAMP_Z,
  STREET_LAMP_ARM_REACH,
  STREET_LAMP_BULB_COLOR,
  STREET_LAMP_GLOBE_Y,
  STREET_LAMP_LIGHT_Z,
  type StreetLampCollider,
} from '../src/world/streetLamps.ts';
import {
  STREET_LAMP_GLOW_MAX_OPACITY,
  streetLampGlowOpacity,
  streetLampPointIntensity,
} from '../src/world/streetLampLighting.ts';

interface LampHost {
  scene: THREE.Scene;
  colliders: StreetLampCollider[];
  poleMat: THREE.MeshStandardMaterial;
  bulbMat: THREE.MeshStandardMaterial;
  lights: THREE.PointLight[];
  glowMats: THREE.MeshBasicMaterial[];
  halos: null;
  isMobileGpu: boolean;
}

function makeHost(isMobileGpu: boolean): LampHost {
  return {
    scene: new THREE.Scene(),
    colliders: [],
    poleMat: new THREE.MeshStandardMaterial(),
    bulbMat: new THREE.MeshStandardMaterial({ color: STREET_LAMP_BULB_COLOR, emissiveIntensity: 0 }),
    lights: [],
    glowMats: [],
    halos: null,
    isMobileGpu,
  };
}

function globesOf(host: LampHost) {
  const globes: { position: THREE.Vector3; material: THREE.Material }[] = [];
  const matrix = new THREE.Matrix4();
  host.scene.updateMatrixWorld();
  host.scene.traverse((obj) => {
    if (!(obj instanceof THREE.InstancedMesh) || obj.material !== host.bulbMat) return;
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, matrix);
      const position = new THREE.Vector3().setFromMatrixPosition(matrix.premultiply(obj.matrixWorld));
      globes.push({ position, material: obj.material });
    }
  });
  return globes;
}

function poolsOf(host: LampHost): THREE.InstancedMesh {
  const pools = host.scene.getObjectByName('kos-street-lamp-glow-pools');
  assert.ok(pools instanceof THREE.InstancedMesh, 'piringan pendar tanah dibuat sebagai InstancedMesh');
  return pools;
}

test('setiap tiang jalan (sisi kos & seberang) punya lengan dan bola lampu', () => {
  const host = makeHost(false);
  buildStreetLamps(host);

  const totalPoles = KOS_SIDE_LAMP_XS.length + ACROSS_LAMP_XS.length;
  assert.equal(host.colliders.length, totalPoles, 'tiap tiang dapat collider di kakinya');

  const globes = globesOf(host);
  assert.equal(globes.length, totalPoles, 'tiap tiang punya satu bola lampu');

  // Semua bola lampu berbagi satu material yang ikut nyala/mati bersama lampu teras.
  assert.equal(globes[0].material, host.bulbMat);
  assert.equal(host.bulbMat.emissiveIntensity, 0, 'siang hari globe mati, dinyalakan weatherSky');

  // Sisi kos: lengan menghadap jalan (+Z). Seberang: lengan menghadap balik ke jalan (-Z).
  const kosGlobeZ = KOS_SIDE_LAMP_Z + STREET_LAMP_ARM_REACH;
  const acrossGlobeZ = ACROSS_LAMP_Z - STREET_LAMP_ARM_REACH;
  let kosSide = 0;
  let acrossSide = 0;
  for (const globe of globes) {
    assert.ok(Math.abs(globe.position.y - STREET_LAMP_GLOBE_Y) < 1e-6);
    if (Math.abs(globe.position.z - kosGlobeZ) < 1e-6) kosSide++;
    if (Math.abs(globe.position.z - acrossGlobeZ) < 1e-6) acrossSide++;
  }
  assert.equal(kosSide, KOS_SIDE_LAMP_XS.length, 'lampu sisi kos menjulur ke arah jalan');
  assert.equal(acrossSide, ACROSS_LAMP_XS.length, 'lampu seberang menjulur balik ke jalan');
});

test('lampu jalan diletakkan di tengah aspal depan kos; HP lebih hemat titik cahaya', () => {
  const desktop = makeHost(false);
  buildStreetLamps(desktop);
  assert.equal(desktop.lights.length, 6, 'desktop: 6 titik cahaya di sepanjang jalan depan kos sampai ujung');
  for (const pl of desktop.lights) {
    assert.equal(pl.intensity, 0, 'siang mati, weatherSky yang menyalakan');
    assert.ok(Math.abs(pl.position.z - STREET_LAMP_LIGHT_Z) < 1e-6, 'cahaya tepat di tengah aspal, bukan di trotoar seberang');
    assert.ok(pl.distance >= 26, `jangkauan cukup untuk seluruh lebar jalan: ${pl.distance}`);
    assert.ok(pl.position.y < 5, 'tinggi lampu jalan tetap di bawah ujung atas tiang');
  }
  // Cahaya tersebar dari ujung kiri sampai ujung kanan jalan (mulut gapura), bukan cuma depan kos.
  const minX = Math.min(...desktop.lights.map((pl) => pl.position.x));
  const maxX = Math.max(...desktop.lights.map((pl) => pl.position.x));
  assert.ok(minX <= -28 && maxX >= 28, `cahaya menjangkau ujung kiri & kanan jalan (${minX}..${maxX})`);

  const mobile = makeHost(true);
  buildStreetLamps(mobile);
  assert.equal(mobile.lights.length, 4, 'HP hemat: 4 titik cahaya, tetap sampai ujung jalan');
  for (const pl of mobile.lights) {
    assert.ok(Math.abs(pl.position.z - STREET_LAMP_LIGHT_Z) < 1e-6);
  }
  const mobileMinX = Math.min(...mobile.lights.map((pl) => pl.position.x));
  const mobileMaxX = Math.max(...mobile.lights.map((pl) => pl.position.x));
  assert.ok(mobileMinX <= -22 && mobileMaxX >= 22, `cahaya HP juga sampai ujung jalan (${mobileMinX}..${mobileMaxX})`);
});

test('tiang lampu berdiri di ujung kiri & kanan jalan supaya mulut gapura tidak gelap', () => {
  const host = makeHost(false);
  buildStreetLamps(host);
  const poleXs = [...KOS_SIDE_LAMP_XS, ...ACROSS_LAMP_XS];
  assert.ok(Math.min(...poleXs) <= -31, 'ada tiang di ujung kiri jalan');
  assert.ok(Math.max(...poleXs) >= 34, 'ada tiang di ujung kanan jalan (depan gapura Pasar)');
  const globes = globesOf(host);
  const globeXs = globes.map((g) => g.position.x);
  assert.ok(Math.min(...globeXs) <= -31 && Math.max(...globeXs) >= 34, 'bola lampu ujung ikut menyala di ujung jalan');
});

test('piringan pendar tanah menutup aspal depan kos & ikut nyala malam lewat material bersama', () => {
  const host = makeHost(false);
  buildStreetLamps(host);

  assert.equal(host.glowMats.length, 1, 'satu material bersama untuk semua piringan');
  const glowMat = host.glowMats[0];
  assert.equal(glowMat.opacity, 0, 'siang cerah piringan tidak terlihat');
  assert.equal(glowMat.blending, THREE.AdditiveBlending);
  assert.equal(glowMat.depthWrite, false);

  const pools = poolsOf(host);
  assert.equal(pools.material, glowMat);
  const totalPoles = KOS_SIDE_LAMP_XS.length + ACROSS_LAMP_XS.length;
  assert.equal(pools.count, totalPoles + host.lights.length, 'tiap bola lampu & tiap titik cahaya punya piringan');

  // Piringan aspal pas di antara kanstin (9.695..16.455); piringan trotoar pas di trotoar (y = 0.12).
  const KOS_SIDEWALK_Z_CENTER = 7.825;
  const ACROSS_SIDEWALK_Z_CENTER = 18.325;
  const matrix = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  let roadPools = 0;
  let sidewalkPools = 0;
  let widest = 0;
  for (let i = 0; i < pools.count; i++) {
    pools.getMatrixAt(i, matrix);
    matrix.decompose(pos, new THREE.Quaternion(), scale);
    assert.ok(pos.y > 0.034, 'piringan di atas garis jalan agar tidak z-fighting');
    if (Math.abs(pos.z - STREET_LAMP_LIGHT_Z) < 1e-6) {
      roadPools++;
      widest = Math.max(widest, scale.x);
      assert.ok(pos.y < 0.06, 'piringan aspal menempel jalan');
      assert.ok(pos.z - scale.z > 9.695 && pos.z + scale.z < 16.455, 'piringan aspal tidak menabrak kanstin');
    } else {
      sidewalkPools++;
      assert.ok(pos.y > 0.12 && pos.y < 0.14, 'piringan menempel permukaan trotoar (y = 0.12)');
      const atKosSidewalk = Math.abs(pos.z - KOS_SIDEWALK_Z_CENTER) < 1e-6;
      const atAcrossSidewalk = Math.abs(pos.z - ACROSS_SIDEWALK_Z_CENTER) < 1e-6;
      assert.ok(atKosSidewalk || atAcrossSidewalk, `piringan trotoar di bawah lampu (${pos.z})`);
    }
  }
  assert.equal(roadPools, host.lights.length, 'piringan pendar ada di tengah aspal depan kos');
  assert.equal(sidewalkPools, totalPoles, 'piringan pendar di trotoar bawah tiap lampu');
  assert.ok(widest >= 4.2, `piringan aspal cukup lebar (${widest})`);
});

test('intensitas & pendar lampu jalan mati saat siang cerah, penuh saat malam', () => {
  assert.equal(streetLampPointIntensity(0), 0);
  assert.equal(streetLampGlowOpacity(0), 0);
  assert.ok(streetLampPointIntensity(8.5) > 8.5, 'lampu jalan lebih terang dari lampu teras');
  assert.ok(Math.abs(streetLampGlowOpacity(8.5) - STREET_LAMP_GLOW_MAX_OPACITY) < 1e-9);

  const dusk = streetLampGlowOpacity(2.4);
  assert.ok(dusk > 0 && dusk < STREET_LAMP_GLOW_MAX_OPACITY, 'senja: pendar mulai naik pelan');
  const rainDay = streetLampPointIntensity(4.2);
  assert.ok(rainDay > 0, 'hujan siang: lampu jalan tetap menyala');
  assert.equal(streetLampPointIntensity(Number.NaN), 0);
});

test('lampu HP memakai empat pasang batch, satu kabel dan pendar tersembunyi saat siang', () => {
  const host = makeHost(true);
  const { group } = buildStreetLamps(host);
  const poles = group.children.filter(o => o instanceof THREE.InstancedMesh && o.material === host.poleMat);
  assert.equal(poles.length, 4);
  const xs = globesOf(host).map(g => g.position.x);
  const expected = [...KOS_SIDE_LAMP_XS, ...ACROSS_LAMP_XS];
  assert.equal(xs.length, expected.length);
  for (let i = 0; i < xs.length; i++) {
    assert.ok(Math.abs(xs[i] - expected[i]) < 1e-5);
    const box = host.colliders[i];
    assert.ok(Math.abs((box.minX + box.maxX) / 2 - xs[i]) < 1e-5);
    assert.equal((box.minZ + box.maxZ) / 2, i < KOS_SIDE_LAMP_XS.length ? KOS_SIDE_LAMP_Z : ACROSS_LAMP_Z);
  }
  const cables = group.children.filter(o => o instanceof THREE.LineSegments);
  assert.equal(cables.length, 1);
  assert.equal(cables[0].geometry.getAttribute('position').count, 120);
  assert.equal(host.glowMats[0].visible, false);
  let triangles = 0;
  for (const o of group.children) {
    if (!(o instanceof THREE.Mesh)) continue;
    const geo = o.geometry;
    triangles += (geo.index?.count ?? geo.getAttribute('position').count) / 3 * (o instanceof THREE.InstancedMesh ? o.count : 1);
  }
  assert.ok(triangles <= 2300, String(triangles));
});
