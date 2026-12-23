import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createInitialState } from '../src/game/save/saveState.ts';
import type { GameState, RoomState, TenantData } from '../src/types.ts';
import {
  ROOM_STATUS_LOOKS,
  ROOM_STATUS_LAMP_X_OFFSET,
  ROOM_STATUS_LAMP_Y_OFFSET,
  applyRoomStatusIndicator,
  buildRoomStatusIndicator,
  isRoomDamaged,
  isRoomTrashDirty,
  resolveRoomStatusVisual,
  type RoomStatusIndicatorHost,
  type RoomStatusIndicatorRefs,
} from '../src/world/roomStatusIndicator.ts';

function fakeTenant(complaint?: Record<string, unknown>): TenantData {
  return {
    id: 't-status',
    name: 'Budi',
    ...(complaint ? { complaint } : {}),
  } as unknown as TenantData;
}

function freshState(): GameState {
  return createInitialState();
}

function primaryRoom(st: GameState): RoomState {
  return st.rooms[0];
}

test('6.1.3: status kamar kosong, terisi, kotor, & rusak dipilih dengan prioritas benar', () => {
  const st = freshState();
  const room = primaryRoom(st);

  // Kamar kosong tanpa sampah depan pintu -> kosong.
  assert.equal(resolveRoomStatusVisual(room, 0, st.trashSpots).status, 'kosong');
  assert.equal(ROOM_STATUS_LOOKS.kosong.icon, '🔑');

  // Ada penghuni -> terisi.
  room.tenant = fakeTenant();
  const occupied = resolveRoomStatusVisual(room, 0, st.trashSpots);
  assert.equal(occupied.status, 'terisi');
  assert.equal(occupied.icon, null);
  assert.equal(occupied.colorHex, 0x22c55e);

  // Sampah aktif di depan kamar ini -> kotor, mengalahkan terisi.
  st.trashSpots.push({ id: 't_r0', roomIndex: 0, x: -4.9, z: -2.45, active: true });
  assert.equal(isRoomTrashDirty(0, st.trashSpots), true);
  assert.equal(isRoomTrashDirty(1, st.trashSpots), false);
  const dirty = resolveRoomStatusVisual(room, 0, st.trashSpots);
  assert.equal(dirty.status, 'kotor');
  assert.equal(dirty.icon, '🧹');

  // Sampah kamar lain / nonaktif tidak ikut mengotori kamar ini.
  st.trashSpots.push({ id: 't_r1', roomIndex: 1, x: 0, z: -2.45, active: true });
  st.trashSpots.push({ id: 't_r0_off', roomIndex: 0, x: 0, z: -2.45, active: false });
  assert.equal(isRoomTrashDirty(0, st.trashSpots), true);
  const other = freshState();
  other.rooms[0].tenant = fakeTenant();
  other.trashSpots.push({ id: 't_other', roomIndex: 2, x: 0, z: 0, active: true });
  assert.equal(resolveRoomStatusVisual(other.rooms[0], 0, other.trashSpots).status, 'terisi');

  // Lampu putus -> rusak, mengalahkan kotor & terisi.
  room.lampBroken = true;
  const broken = resolveRoomStatusVisual(room, 0, st.trashSpots);
  assert.equal(broken.status, 'rusak');
  assert.equal(broken.pulse, true);
  assert.equal(broken.icon, '🔧');

  // Furnitur di bawah 30% -> rusak walau lampu sudah normal.
  room.lampBroken = false;
  room.furniture.kasur = true;
  room.furnitureCondition = { kasur: 20 };
  assert.equal(isRoomDamaged(room), true);
  assert.equal(resolveRoomStatusVisual(room, 0, st.trashSpots).status, 'rusak');

  // Keluhan bocor aktif -> rusak.
  room.furnitureCondition = { kasur: 80 };
  room.tenant = fakeTenant({ id: 'cmp1', kind: 'ac_bocor', message: 'Bocor', rewardMoney: 0, resolved: false });
  assert.equal(resolveRoomStatusVisual(room, 0, st.trashSpots).status, 'rusak');

  // Tanpa daftar sampah (save lama) tetap aman.
  const noTrash = freshState();
  assert.equal(resolveRoomStatusVisual(noTrash.rooms[0], 0, undefined).status, 'kosong');
});

test('6.1.3: applyRoomStatusIndicator hanya menulis material saat status berubah', () => {
  const lampMat = new THREE.MeshStandardMaterial();
  const iconMat = new THREE.SpriteMaterial();
  const iconSprite = new THREE.Sprite(iconMat);
  const iconTex = new THREE.Texture();
  const refs: RoomStatusIndicatorRefs = {
    lampMat,
    iconMat,
    iconSprite,
    iconMaps: { rusak: iconTex, kotor: iconTex, kosong: iconTex },
    lastStatus: undefined,
  };

  applyRoomStatusIndicator(refs, ROOM_STATUS_LOOKS.rusak);
  assert.equal(refs.lastStatus, 'rusak');
  assert.equal(lampMat.color.getHex(), 0xf97316);
  assert.equal(lampMat.emissive.getHex(), 0xea580c);
  assert.ok(lampMat.emissiveIntensity >= 0.8);
  assert.equal(iconMat.map, iconTex);
  assert.equal(iconSprite.visible, true);

  applyRoomStatusIndicator(refs, ROOM_STATUS_LOOKS.terisi);
  assert.equal(lampMat.color.getHex(), 0x22c55e);
  assert.equal(iconSprite.visible, false, 'kamar terisi cukup lampu hijau tanpa ikon');

  // Status sama -> tidak menulis ulang warna (hemat kerja GPU).
  lampMat.color.setHex(0x123456);
  applyRoomStatusIndicator(refs, ROOM_STATUS_LOOKS.terisi);
  assert.equal(lampMat.color.getHex(), 0x123456);

  applyRoomStatusIndicator(refs, ROOM_STATUS_LOOKS.kosong);
  assert.equal(lampMat.color.getHex(), 0x94a3b8);
  assert.equal(iconMat.map, iconTex);
  assert.equal(iconSprite.visible, true);
});

function withMockCanvas<T>(fn: () => T): T {
  const prevDoc = (globalThis as unknown as { document?: unknown }).document;
  const mockCtx = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '',
    textAlign: 'center',
    textBaseline: 'middle',
    clearRect: () => {},
    fillRect: () => {},
    beginPath: () => {},
    arc: () => {},
    roundRect: () => {},
    fill: () => {},
    stroke: () => {},
    fillText: () => {},
    moveTo: () => {},
    lineTo: () => {},
    scale: () => {},
  };
  (globalThis as unknown as { document: unknown }).document = {
    createElement: (tag: string) => {
      if (tag === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => mockCtx,
        };
      }
      return {};
    },
  };
  try {
    return fn();
  } finally {
    (globalThis as unknown as { document?: unknown }).document = prevDoc;
  }
}

test('6.1.3: builder memasang rumah lampu + ikon di panel kiri depan pintu & menyiapkan ikon status', () => {
  withMockCanvas(() => {
    const parent = new THREE.Group();
    const boxes: { x: number; y: number; z: number }[] = [];
    const host: RoomStatusIndicatorHost = {
      mat: (color, roughness) => new THREE.MeshStandardMaterial({ color, roughness }),
      addBox: (w, h, d, x, y, z, material, p, castShadow, receiveShadow) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
        mesh.position.set(x, y, z);
        mesh.castShadow = Boolean(castShadow);
        mesh.receiveShadow = Boolean(receiveShadow);
        (p ?? parent).add(mesh);
        boxes.push({ x, y, z });
        return mesh;
      },
    };
    const cx = 4;
    const baseY = 3.18;
    const refs = buildRoomStatusIndicator(host, cx, baseY, parent);

    assert.equal(boxes.length, 2, 'rumah lampu + bezel gelap');
    for (const b of boxes) {
      assert.equal(b.x, cx + ROOM_STATUS_LAMP_X_OFFSET);
      assert.equal(b.y, baseY + ROOM_STATUS_LAMP_Y_OFFSET);
    }
    assert.equal(refs.lastStatus, undefined);
    assert.equal(refs.iconSprite.visible, false);
    assert.ok(Math.abs(refs.iconSprite.position.x - (cx + ROOM_STATUS_LAMP_X_OFFSET)) < 1e-6);
    assert.equal(refs.iconSprite.parent, parent);
    assert.ok(refs.iconMaps.rusak instanceof THREE.Texture);
    assert.ok(refs.iconMaps.kotor instanceof THREE.Texture);
    assert.ok(refs.iconMaps.kosong instanceof THREE.Texture);

    applyRoomStatusIndicator(refs, ROOM_STATUS_LOOKS.kotor);
    assert.equal(refs.iconSprite.visible, true);
    assert.equal(refs.iconMat.map, refs.iconMaps.kotor);
  });
});

test('6.1.3: sinkronisasi status terpasang di roomTenantSync & denyut lampu rusak di roomDamageFx', async () => {
  const fs = await import('node:fs');
  const tenantSrc = fs.readFileSync('src/world/roomTenantSync.ts', 'utf8');
  assert.ok(tenantSrc.includes('applyRoomStatusIndicator(rv.statusIndicator, resolveRoomStatusVisual(rState, idx, state.trashSpots))'));
  const damageSrc = fs.readFileSync('src/world/roomDamageFx.ts', 'utf8');
  assert.ok(damageSrc.includes("statusRefs.lastStatus === 'rusak'"));
  const worldSrc = fs.readFileSync('src/world/KosWorld.ts', 'utf8');
  assert.ok(worldSrc.includes('statusIndicator') && worldSrc.includes('RoomStatusIndicatorRefs'));
});
