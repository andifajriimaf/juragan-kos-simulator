import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ROOM_CORNICE_HEIGHT,
  ROOM_LAMP_ROSE_Y,
  ROOM_LAMP_SHADE_Y,
  ROOM_LAMP_Z,
  ROOM_SKIRTING_HEIGHT,
  ROOM_TRIM_DEPTH,
  buildRoomCeilingLampFixture,
  buildRoomWallTrim,
  type RoomInteriorPolishHost,
} from '../src/world/roomInteriorPolish.ts';

interface BoxCall {
  w: number;
  h: number;
  d: number;
  x: number;
  y: number;
  z: number;
  material: THREE.Material;
  castShadow: boolean;
  receiveShadow: boolean;
}

function makeHost(): {
  host: RoomInteriorPolishHost;
  parent: THREE.Group;
  calls: BoxCall[];
} {
  const parent = new THREE.Group();
  const calls: BoxCall[] = [];
  const host: RoomInteriorPolishHost = {
    mat: (color, roughness) => new THREE.MeshStandardMaterial({ color, roughness }),
    addBox: (w, h, d, x, y, z, material, p, castShadow, receiveShadow) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(x, y, z);
      mesh.castShadow = Boolean(castShadow);
      mesh.receiveShadow = Boolean(receiveShadow);
      (p ?? parent).add(mesh);
      calls.push({
        w,
        h,
        d,
        x,
        y,
        z,
        material,
        castShadow: Boolean(castShadow),
        receiveShadow: Boolean(receiveShadow),
      });
      return mesh;
    },
  };
  return { host, parent, calls };
}

test('6.1.1: rumah lampu plafon menutup bohlam dengan kap kain terbuka & geometri bersama', () => {
  const { host } = makeHost();
  const roomA = new THREE.Group();
  const roomB = new THREE.Group();
  buildRoomCeilingLampFixture(host, 4, 0, roomA);
  buildRoomCeilingLampFixture(host, -4, 0, roomB);

  assert.equal(roomA.children.length, 3, 'ros + tangkai + kap lampu');
  const [rose, rod, shade] = roomA.children;
  assert.equal(rose.position.x, 4);
  assert.equal(rose.position.y, ROOM_LAMP_ROSE_Y);
  assert.equal(rod.position.z, ROOM_LAMP_Z);
  assert.equal(shade.position.y, ROOM_LAMP_SHADE_Y);

  const shadeGeo = (shade as THREE.Mesh).geometry as THREE.CylinderGeometry;
  const params = shadeGeo.parameters;
  assert.equal(params.height, 0.3);
  assert.equal(params.radiusBottom, 0.36);
  assert.equal(params.radiusTop, 0.15);
  assert.equal(params.openEnded, true, 'kap terbuka agar bohlam tetap terlihat & bersinar');

  const shadeMat = (shade as THREE.Mesh).material as THREE.MeshStandardMaterial;
  assert.equal(shadeMat.side, THREE.DoubleSide, 'dinding dalam kap lampu ikut terlihat dari bawah');
  assert.equal(shadeMat.color.getHex(), 0xfef3c7);
  assert.equal(shade.castShadow, false, 'kap lampu kecil tidak perlu cast shadow di HP');

  // Bohlam r=0.15 di y=2.96 harus muat di dalam kap (2.82..3.12).
  assert.ok(ROOM_LAMP_SHADE_Y - 0.15 >= 2.82 - 1e-9);
  assert.ok(ROOM_LAMP_SHADE_Y + 0.15 <= 3.12 + 1e-9);

  // Geometri bersama antar kamar (hemat memori GPU).
  const roomBShade = roomB.children[2] as THREE.Mesh;
  assert.equal(roomBShade.geometry, (shade as THREE.Mesh).geometry);
});

test('6.1.1: plint & lis plafon kayu mengikuti dinding kamar tanpa collider & tanpa cast shadow', () => {
  const { host, parent, calls } = makeHost();
  const trimMat = new THREE.MeshStandardMaterial();
  const cx = 4;
  const divZ = -8.15;
  buildRoomWallTrim(host, cx, 0, divZ, trimMat, parent);

  assert.equal(parent.children.length, 6, '2 plint + 2 lis plafon + 2 plint sekat kamar mandi');
  assert.equal(calls.length, 6);
  for (const c of calls) {
    assert.equal(c.material, trimMat);
    assert.equal(c.castShadow, false, 'lis kecil tidak membebani shadow pass');
    assert.equal(c.receiveShadow, true);
    assert.ok(
      c.w === ROOM_TRIM_DEPTH || c.d === ROOM_TRIM_DEPTH,
      'ketebalan trim tipis di dinding'
    );
    assert.ok(c.x > cx - 1.9 && c.x < cx + 1.9, 'trim tetap di dalam kamar');
    assert.ok(c.z < -3.5 && c.z > divZ, 'trim tidak menembus dinding depan/sekat');
  }

  // Plint bawah duduk tepat di atas lantai (0.166) & lis plafon rata dengan puncak dinding (3.165).
  const skirtings = calls.filter((c) => c.h === ROOM_SKIRTING_HEIGHT);
  const cornices = calls.filter((c) => c.h === ROOM_CORNICE_HEIGHT);
  assert.equal(skirtings.length, 4);
  assert.equal(cornices.length, 2);
  for (const c of skirtings) {
    assert.ok(Math.abs(c.y - c.h / 2 - 0.166) < 1e-6);
  }
  for (const c of cornices) {
    assert.ok(Math.abs(c.y + c.h / 2 - 3.165) < 1e-6);
  }

  // Plint sekat kamar mandi berada di muka kamar tidur (divZ + 0.08 + setengah tebal trim).
  const dividerSkirt = skirtings.find((c) => c.w < 2 && c.d === ROOM_TRIM_DEPTH);
  assert.ok(dividerSkirt);
  assert.ok(Math.abs(dividerSkirt.z - (divZ + 0.08 + ROOM_TRIM_DEPTH / 2)) < 1e-6);

  // Blok B lebih dalam 1,2 m -> trim dinding memanjang mengikuti kamar VIP.
  const { host: hostB, calls: callsB } = makeHost();
  buildRoomWallTrim(hostB, 10.5, 0, -9.35, trimMat, new THREE.Group());
  const lenA = Math.max(...calls.map((c) => c.d));
  const lenB = Math.max(...callsB.map((c) => c.d));
  assert.ok(Math.abs(lenB - lenA - 1.2) < 1e-6);
});

test('6.1.1: roomInteriorBuilder memanggil fixture lampu, lis dinding, & indikator status kamar', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync('src/world/roomInteriorBuilder.ts', 'utf8');
  assert.ok(src.includes('buildRoomCeilingLampFixture(host, cx, baseY, parent)'));
  assert.ok(src.includes('buildRoomWallTrim(host, cx, baseY, divZ, darkWoodMat, parent)'));
  assert.ok(src.includes('buildRoomStatusIndicator(host, cx, baseY, parent)'));
  assert.ok(src.includes('ROOM_LAMP_BULB_Y'));
});
