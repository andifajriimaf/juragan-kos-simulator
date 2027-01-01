import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createInitialState, createRoom } from '../src/game/save/saveState.ts';
import { buildKosMap, locateMapPlayer, roomMapStatus } from '../src/game/core/kosMap.ts';
import { playerMarker } from '../src/ui/phone/mapLayout.ts';
import { renderMapTab } from '../src/ui/phone/mapTab.ts';
import { renderHomeTab } from '../src/ui/phone/homeTab.ts';
import {
  renderRoomCardHtml,
  resolveRoomsModalFocusFilter,
  roomCardDomId,
  setActiveRoomFilter,
} from '../src/ui/modals/roomsModal.ts';
import { getRatingTierInfo } from '../src/data/economyConfig.ts';

function setTenant(st: GameState, idx: number, rentStatus: 'paid' | 'due' | 'late'): void {
  st.rooms[idx].tenant = {
    name: `Penghuni ${idx + 1}`,
    rentStatus,
  } as unknown as NonNullable<GameState['rooms'][number]['tenant']>;
}

test('peta kos mengikuti kamar & ekspansi yang dimiliki beserta status tiap kamar', () => {
  const st = createInitialState();
  assert.equal(roomMapStatus(st.rooms[0]), 'empty');

  const base = buildKosMap(st);
  assert.equal(base.floors.length, 1);
  assert.equal(base.floors[0].block, 'A');
  assert.equal(base.floors[0].floor, 1);
  assert.deepEqual(
    base.rooms.map((r) => r.id),
    [101, 102, 103]
  );
  assert.equal(base.totalCount, 3);
  assert.equal(base.occupiedCount, 0);
  assert.equal(base.emptyCount, 3);
  assert.equal(base.dueCount, 0);
  assert.equal(base.floors[0].rooms.every((r) => r.status === 'empty'), true);

  setTenant(st, 0, 'paid');
  setTenant(st, 1, 'due');
  setTenant(st, 2, 'late');
  assert.equal(roomMapStatus(st.rooms[0]), 'occupied');
  assert.equal(roomMapStatus(st.rooms[1]), 'due');
  assert.equal(roomMapStatus(st.rooms[2]), 'due');

  const occupied = buildKosMap(st);
  assert.equal(occupied.occupiedCount, 3);
  assert.equal(occupied.dueCount, 2);
  assert.equal(occupied.emptyCount, 0);
  assert.deepEqual(
    occupied.floors[0].rooms.map((r) => r.status),
    ['occupied', 'due', 'due']
  );
  assert.equal(occupied.floors[0].occupiedCount, 3);
  assert.equal(occupied.floors[0].dueCount, 2);

  // Lantai/Blok baru hanya muncul setelah kamar ekspansinya ada (sudah dimiliki).
  st.rooms.push(createRoom(201, 2, 'A', false, false));
  const withA2 = buildKosMap(st);
  assert.deepEqual(
    withA2.floors.map((f) => `${f.block}-${f.floor}`),
    ['A-1', 'A-2']
  );
  st.rooms.push(createRoom(301, 1, 'B', false, false));
  const withB1 = buildKosMap(st);
  assert.deepEqual(
    withB1.floors.map((f) => `${f.block}-${f.floor}`),
    ['A-1', 'A-2', 'B-1']
  );
  st.rooms.push(createRoom(401, 2, 'B', false, false));
  const full = buildKosMap(st);
  assert.deepEqual(
    full.floors.map((f) => `${f.block}-${f.floor}`),
    ['A-1', 'A-2', 'B-1', 'B-2']
  );
  assert.deepEqual(
    full.floors[3].rooms.map((r) => r.id),
    [401]
  );
});

test('penanda pemain menyesuaikan posisi di denah blok/lantai atau halaman', () => {
  const st = createInitialState();
  const noPos = locateMapPlayer(buildKosMap(st).floors, null);
  assert.equal(noPos.area, 'yard');
  assert.equal(noPos.xRatio, 0.5);

  const yard = locateMapPlayer(buildKosMap(st).floors, { x: 0, y: 0, z: 4 });
  assert.equal(yard.area, 'yard');
  assert.equal(yard.block, null);
  assert.ok(yard.xRatio >= 0.22 && yard.xRatio <= 0.94);

  // Di dalam kamar Blok A Lantai 1: penanda masuk ke lorong kolom kamar terdekat.
  const mid = locateMapPlayer(buildKosMap(st).floors, { x: 0, y: 0, z: -5 });
  assert.deepEqual(
    { area: mid.area, block: mid.block, floor: mid.floor },
    { area: 'block', block: 'A', floor: 1 }
  );
  assert.ok(Math.abs(mid.xRatio - 0.5) < 1e-9);
  const left = locateMapPlayer(buildKosMap(st).floors, { x: -4, y: 0, z: -5 });
  assert.ok(Math.abs(left.xRatio - 1 / 6) < 1e-9);
  const right = locateMapPlayer(buildKosMap(st).floors, { x: 4, y: 0, z: -5 });
  assert.ok(Math.abs(right.xRatio - 5 / 6) < 1e-9);

  // Lantai 2 belum dimiliki -> penanda turun ke halaman (bukan ke denah yang tidak ada).
  const floor2Missing = locateMapPlayer(buildKosMap(st).floors, { x: -4, y: 3.5, z: -5 });
  assert.equal(floor2Missing.area, 'yard');

  st.rooms.push(createRoom(201, 2, 'A', false, false));
  st.rooms.push(createRoom(301, 1, 'B', false, false));
  const floors = buildKosMap(st).floors;
  const floor2 = locateMapPlayer(floors, { x: -4, y: 3.5, z: -5 });
  assert.deepEqual(
    { area: floor2.area, block: floor2.block, floor: floor2.floor },
    { area: 'block', block: 'A', floor: 2 }
  );
  const blokB = locateMapPlayer(floors, { x: 10.5, y: 0, z: -5 });
  assert.deepEqual(
    { area: blokB.area, block: blokB.block, floor: blokB.floor },
    { area: 'block', block: 'B', floor: 1 }
  );
  assert.ok(Math.abs(blokB.xRatio - 1 / 6) < 1e-9);
});

test('layar Peta Kos menampilkan header, grid kamar berstatus, legenda, dan penanda pemain', () => {
  const st = createInitialState();
  setTenant(st, 0, 'paid');
  setTenant(st, 1, 'due');

  const html = renderMapTab(st, { playerPos: { x: 0, y: 0, z: -5 } });
  assert.match(html, /class="phone-app-header map-header"/);
  assert.match(html, /Peta Kos/);
  assert.match(html, /2\/3 kamar terisi/);
  assert.match(html, /data-map-key="/);
  assert.equal((html.match(/data-map-room="/g) || []).length, 3);
  assert.match(html, /class="map-room occupied" data-map-room="101" aria-label="Kamar 101: terisi"/);
  assert.match(html, /class="map-room due" data-map-room="102" aria-label="Kamar 102: jatuh tempo"/);
  assert.match(html, /class="map-room empty" data-map-room="103" aria-label="Kamar 103: kosong"/);
  assert.match(html, /class="map-floor has-player" data-map-floor="A-1"/);
  assert.equal((html.match(/data-map-player/g) || []).length, 1);
  assert.match(html, /map-legend-dot occupied/);
  assert.match(html, /map-legend-dot empty/);
  assert.match(html, /map-legend-dot due/);
  assert.match(html, /map-legend-player/);
  assert.match(html, /map-hint/);
  assert.match(html, /Terisi/);
  assert.match(html, /Kosong/);
  assert.match(html, /Jatuh Tempo/);
  assert.match(html, />Kamu</);

  // Di halaman: penanda ada di pita halaman, bukan di denah lantai.
  const yardHtml = renderMapTab(st, { playerPos: { x: 0, y: 0, z: 4 } });
  assert.match(yardHtml, /data-map-player/);
  assert.match(yardHtml, /Posisi kamu sekarang/);
  assert.equal((yardHtml.match(/map-floor has-player/g) || []).length, 0);
  assert.equal((yardHtml.match(/data-map-player/g) || []).length, 1);

  // Ekspansi menambah bagian blok/lantai di peta.
  st.rooms.push(createRoom(201, 2, 'A', false, false));
  st.rooms.push(createRoom(301, 1, 'B', false, false));
  const expanded = renderMapTab(st);
  assert.match(expanded, /data-map-floor="A-2"/);
  assert.match(expanded, /data-map-floor="B-1"/);
  assert.equal((expanded.match(/data-map-room="/g) || []).length, 5);
  assert.equal((expanded.match(/data-map-player/g) || []).length, 1);

  // Aplikasi Peta Kos ada di beranda HP Juragan.
  const home = renderHomeTab(st, { phoneTheme: 'daylight', showPhoneGuide: false });
  assert.match(home, /data-app="peta"/);
  assert.match(home, /Peta Kos/);
});

test('peta ilustrasi menampilkan pin zona, laundry terkunci, dan kartu aksi pin terpilih', () => {
  const st = createInitialState();
  const html = renderMapTab(st);
  assert.match(html, /class="map-art"/);
  for (const pin of ['gerbang', 'lahan_kiri', 'pasar', 'laundry', 'warung_pecel', 'kompleks', 'rumah_juragan']) {
    assert.match(html, new RegExp(`data-map-pin="${pin}"`));
  }
  assert.match(html, /class="map-pin map-pin--laundry locked"/);
  assert.match(html, /data-fast-travel="laundry"[^>]*disabled/);
  assert.match(html, /Rumah Juragan/);
  assert.match(html, /Kompleks Kos/);

  const selectedPasar = renderMapTab(st, { selectedPin: 'pasar' });
  assert.match(selectedPasar, /class="map-tooltip"/);
  assert.match(selectedPasar, /Lompat ke Sini/);
  assert.match(selectedPasar, /data-map-pin-close/);
  const selectedOwner = renderMapTab(st, { selectedPin: 'rumah_juragan' });
  assert.match(selectedOwner, /data-map-owner-room/);
  const selectedKompleks = renderMapTab(st, { selectedPin: 'kompleks' });
  assert.match(selectedKompleks, /data-map-open-rooms/);
  assert.match(selectedKompleks, /Buka Kamar Kos/);

  // Penanda "Kamu" mengikuti zona aktif, tetap satu penanda saja.
  for (const view of [{ zone: 'market' as const }, { zone: 'left_lot' as const }, { ownerRoom: true }]) {
    const zoneHtml = renderMapTab(st, view);
    assert.equal((zoneHtml.match(/data-map-player/g) || []).length, 1);
    assert.match(zoneHtml, /map-player-pin--zone/);
  }
});

test('ketuk kamar di peta membuka Kamar Kos yang tersorot di kamar itu', () => {
  const st = createInitialState();
  setTenant(st, 0, 'paid');
  const tier = getRatingTierInfo(st.rating);

  const attr = roomCardDomId(101);
  assert.equal(attr, 'room-card-101');

  const card = renderRoomCardHtml(st, st.rooms[0], 0, tier, 0, [], true);
  assert.match(card, /id="room-card-101"/);
  assert.match(card, /data-room-card="101"/);
  assert.match(card, /class="card-row room-card-focus"/);
  const plain = renderRoomCardHtml(st, st.rooms[1], 1, tier, 0, [], false);
  assert.match(plain, /id="room-card-102"/);
  assert.equal(plain.includes('room-card-focus'), false);

  // Filter yang sedang aktif tidak menyembunyikan kamar yang dituju dari peta.
  assert.equal(resolveRoomsModalFocusFilter(st.rooms, 'empty', 101), 'all');
  assert.equal(resolveRoomsModalFocusFilter(st.rooms, 'empty', 102), 'empty');
  setActiveRoomFilter('occupied');
  assert.equal(resolveRoomsModalFocusFilter(st.rooms, 'occupied', 102), 'all');
  assert.equal(resolveRoomsModalFocusFilter(st.rooms, 'occupied', 101), 'occupied');
  assert.equal(resolveRoomsModalFocusFilter(st.rooms, 'occupied', 999), 'occupied');
  setActiveRoomFilter('all');
});

test('Peta Kampung memakai potret HUD dan tiga jalan tertutup tanpa aksi perjalanan', () => {
  const st = createInitialState();
  for (const gender of ['female', 'male'] as const) {
    st.player.gender = gender;
    st.player.useIbuKosModel = false;
    const html = renderMapTab(st);
    assert.ok(html.includes('hud-' + (gender === 'female' ? 'ibu' : 'bapak') + '.webp'));
    assert.equal(html.match(/class="village-lock"/g)?.length, 3);
    assert.equal(html.match(/data-map-place="/g)?.length, 4);
    assert.equal(html.match(/data-map-player/g)?.length, 1);
  }
  st.player.useIbuKosModel = true;
  assert.match(renderMapTab(st), /hud-ibu.webp/);
});

test('peta mengikuti jam Warung Bu Dewi tanpa mengunci perjalanan', () => {
  const st = createInitialState();
  for (const [hour, status] of [[16.5, 'Bersiap'], [17, 'Buka'], [22.9, 'Buka'], [23, 'Tutup']] as const) {
    st.timeOfDay = hour;
    const html = renderMapTab(st, { selectedPin: 'warung_pecel' });
    assert.ok(html.includes(status + ' · 17.00–23.00'));
    assert.ok(html.includes('data-fast-travel="warung_pecel">'));
  }
});

test('penanda mengikuti kedua ujung dan tengah dermaga, terpisah dari jalan batu dan kebun', () => {
  const at = (x: number, z: number) => playerMarker('left_lot', false, { x, y: 0.34, z });
  const south = at(8.5, 2);
  const middle = at(8.5, -11);
  const north = at(8.5, -20);
  assert.ok(south.left < middle.left && middle.left < north.left);
  for (const point of [south, middle, north]) {
    assert.ok(point.left > 30 && point.left < 66);
    assert.equal(point.top, 25);
  }
  assert.ok(at(0, -5).top < middle.top);
  assert.equal(at(11.4, 6.25).left, 30);
  assert.equal(at(10.6, -29.2).left, 66);
  assert.ok(at(11.4, 6.25).top > middle.top);
});
