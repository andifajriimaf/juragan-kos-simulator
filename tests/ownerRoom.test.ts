import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  EXTERIOR_OWNER_DOOR_POS,
  OWNER_HOME_HOUSE,
  OWNER_ROOM_BED_LOCAL,
  OWNER_ROOM_DESK_CHAIR,
  OWNER_ROOM_DESK_STAND,
  OWNER_ROOM_ENTRY,
  OWNER_ROOM_EXTERIOR_SPAWN,
  OWNER_ROOM_ORIGIN_X,
  OWNER_ROOM_ORIGIN_Z,
  OWNER_ROOM_READ_SIT_DELAY_MS,
  OWNER_ROOM_WAKE_SPOT,
  OWNER_ROOM_WALK_BOUNDS,
  isAtOwnerDeskChair,
  isInsideOwnerRoomBounds,
} from '../src/game/core/ownerRoom.ts';
import { WALK_AREA } from '../src/world/walkArea.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { isInteractionSkipped, type InteractionProbe } from '../src/game/core/interactionRules.ts';
import { resolveInteractionLabel } from '../src/game/core/interactionLabels.ts';
import { interactionUnavailableReason } from '../src/game/core/interactionUnavailable.ts';
import {
  cancelOwnerRoomDeskRead,
  performOwnerRoomDeskInteraction,
  type OwnerRoomDeskHost,
} from '../src/ui/interactions/ownerRoom.ts';

/** Tengah Warung Bu Dewi (lihat `warungTendaSync`: warung tenda di seberang jalan). */
const WARUNG_BU_DEWI_X = 4.7;

function probeAt(x: number, y: number, z: number): InteractionProbe {
  return {
    player: { x, y, z },
    isSitting: false,
    carryingPlant: false,
    ojolReadyForPickup: false,
  };
}

test('Rumah Juragan: batas interior, gerbang seberang jalan, & titik masuk/keluar konsisten', () => {
  assert.equal(isInsideOwnerRoomBounds(OWNER_ROOM_ENTRY.x, OWNER_ROOM_ENTRY.z), true);
  assert.equal(isInsideOwnerRoomBounds(OWNER_ROOM_ORIGIN_X, OWNER_ROOM_ORIGIN_Z), true);
  // Di depan gerbang rumah seberang & di halaman kos bukan area interior.
  assert.equal(isInsideOwnerRoomBounds(EXTERIOR_OWNER_DOOR_POS.x, EXTERIOR_OWNER_DOOR_POS.z), false);
  assert.equal(isInsideOwnerRoomBounds(0, 2.8), false);

  const b = OWNER_ROOM_WALK_BOUNDS;
  assert.ok(OWNER_ROOM_ENTRY.x > b.minX && OWNER_ROOM_ENTRY.x < b.maxX);
  assert.ok(OWNER_ROOM_ENTRY.z > b.minZ && OWNER_ROOM_ENTRY.z < b.maxZ);
  // Gerbang rumah ada di seberang jalan (bukan di halaman kos), di rumah samping warung.
  assert.ok(EXTERIOR_OWNER_DOOR_POS.z > WALK_AREA.roadZ + 8, 'gerbang Rumah Juragan di seberang jalan');
  assert.equal(EXTERIOR_OWNER_DOOR_POS.x, OWNER_HOME_HOUSE.centerX);
  assert.ok(Math.abs(EXTERIOR_OWNER_DOOR_POS.x - WARUNG_BU_DEWI_X) < 8, 'masih di samping Warung Bu Dewi');
  // Spawn keluar ada di trotoar seberang, menghadap jalan & kos (di depan gerbang).
  assert.equal(OWNER_ROOM_EXTERIOR_SPAWN.x, EXTERIOR_OWNER_DOOR_POS.x);
  assert.ok(OWNER_ROOM_EXTERIOR_SPAWN.z < EXTERIOR_OWNER_DOOR_POS.z);
  assert.ok(OWNER_ROOM_EXTERIOR_SPAWN.z > WALK_AREA.roadZ);
  assert.equal(isInsideOwnerRoomBounds(OWNER_ROOM_EXTERIOR_SPAWN.x, OWNER_ROOM_EXTERIOR_SPAWN.z), false);
});

test('Rumah Juragan: titik bangun tidur ada di samping kanan kasur, tetap di dalam kamar', () => {
  const wake = OWNER_ROOM_WAKE_SPOT;
  const b = OWNER_ROOM_WALK_BOUNDS;
  assert.equal(isInsideOwnerRoomBounds(wake.x, wake.z), true);
  assert.ok(wake.x > b.minX && wake.x < b.maxX);
  assert.ok(wake.z > b.minZ && wake.z < b.maxZ);
  assert.equal(wake.y, 0);
  assert.equal(wake.facingYaw, 0, 'menghadap tengah kamar & pintu');

  // Di samping kanan kasur (bukan di atas kasur), dengan jarak aman dari tepi kasur.
  const localX = wake.x - OWNER_ROOM_ORIGIN_X;
  const localZ = wake.z - OWNER_ROOM_ORIGIN_Z;
  const bedRightEdgeX = OWNER_ROOM_BED_LOCAL.x + 0.64;
  assert.ok(localX >= bedRightEdgeX + 0.3, 'cukup jauh dari tepi kasur untuk radius pemain');
  assert.ok(localZ > OWNER_ROOM_BED_LOCAL.z - 1.08 && localZ < OWNER_ROOM_BED_LOCAL.z + 1.08);
});

test('Rumah Juragan: selesai tidur tetap di dalam kamar (bukan dilempar ke halaman kos)', () => {
  const mainSrc = readFileSync(resolve('src/main.ts'), 'utf8');
  const wakeIdx = mainSrc.indexOf('private wakeInOwnerRoomImmediate(chosenBed?: HomeBed): void');
  assert.ok(wakeIdx > 0, 'helper bangun di kamar harus ada');
  const wakeBody = mainSrc.slice(wakeIdx, mainSrc.indexOf('private exitOwnerRoomImmediate', wakeIdx));
  assert.ok(wakeBody.includes('this.world.enterOwnerRoom()'));
  assert.ok(wakeBody.includes('OWNER_ROOM_WAKE_SPOT'));
  assert.ok(wakeBody.includes('getOwnerRoomWalkBounds(this.state.ownerHouse?.house)'));
  assert.ok(wakeBody.includes('this.controls.resetStandingAt('));

  const finishWakeIdx = mainSrc.indexOf('const finishWake = () => {');
  assert.ok(finishWakeIdx > 0);
  const finishWakeBody = mainSrc.slice(finishWakeIdx, mainSrc.indexOf('if (fadeEl) {', finishWakeIdx));
  assert.ok(finishWakeBody.includes('this.wakeInOwnerRoomImmediate(chosenBed)'));
  assert.equal(finishWakeBody.includes('resetToYard'), false, 'tidak dipindah ke halaman kos');
  assert.equal(finishWakeBody.includes('exitOwnerRoomImmediate'), false, 'tidak keluar dari Rumah Juragan');
});

test('Rumah Juragan: label interaksi ringkas (pintu, kasur, meja)', () => {
  const st = createInitialState();
  assert.equal(resolveInteractionLabel({ id: 'owner_room_entry', kind: 'owner_room_entry', label: '' }, st), 'Masuk Rumah');
  assert.equal(resolveInteractionLabel({ id: 'owner_room_exit', kind: 'owner_room_exit', label: '' }, st), 'Keluar Rumah');
  assert.equal(resolveInteractionLabel({ id: 'owner_room_desk', kind: 'owner_room_desk', label: '' }, st), 'Baca Buku Catatan Juragan');
  assert.equal(resolveInteractionLabel({ id: 'owner_room_switch', kind: 'owner_room_switch', label: '' }, st), 'Saklar Lampu Rumah');

  // Tombol kasur selalu ringkas "Tidur" (malam maupun siang).
  st.timeOfDay = 22;
  assert.equal(resolveInteractionLabel({ id: 'bed', kind: 'owner_room_bed', label: '' }, st), 'Tidur');
  st.timeOfDay = 10;
  assert.equal(resolveInteractionLabel({ id: 'bed', kind: 'owner_room_bed', label: '' }, st), 'Tidur');
});

test('Rumah Juragan: aturan skip & alasan terkunci memakai batas interior', () => {
  const st = createInitialState();
  const outside = probeAt(OWNER_ROOM_EXTERIOR_SPAWN.x, 0, OWNER_ROOM_EXTERIOR_SPAWN.z);
  const inside = probeAt(OWNER_ROOM_ENTRY.x, 0, OWNER_ROOM_ENTRY.z);

  const entry = { id: 'owner_door', kind: 'owner_room_entry' as const, label: '' };
  const exit = { id: 'owner_exit', kind: 'owner_room_exit' as const, label: '' };
  const bed = { id: 'owner_bed', kind: 'owner_room_bed' as const, label: '' };
  const desk = { id: 'owner_desk', kind: 'owner_room_desk' as const, label: '' };
  const switchBtn = { id: 'owner_switch', kind: 'owner_room_switch' as const, label: '' };

  assert.equal(isInteractionSkipped(entry, st, outside), false);
  assert.equal(isInteractionSkipped(exit, st, outside), true);
  assert.equal(isInteractionSkipped(bed, st, outside), true);
  assert.equal(isInteractionSkipped(desk, st, outside), true);
  assert.equal(isInteractionSkipped(switchBtn, st, outside), true);
  assert.equal(interactionUnavailableReason(exit, st, outside), 'Masuk ke Rumah Juragan dulu');

  assert.equal(isInteractionSkipped(entry, st, inside), true);
  assert.equal(isInteractionSkipped(exit, st, inside), false);
  assert.equal(isInteractionSkipped(bed, st, inside), false);
  assert.equal(isInteractionSkipped(desk, st, inside), false);
  assert.equal(isInteractionSkipped(switchBtn, st, inside), false);
  assert.equal(interactionUnavailableReason(entry, st, inside), 'Sudah di dalam Rumah Juragan');
  assert.equal(interactionUnavailableReason(bed, st, inside), null);
  assert.equal(interactionUnavailableReason(switchBtn, st, inside), null);
});

test('Rumah Juragan: kursi meja catatan ada di depan meja & titik bangkit di belakang kursi', () => {
  const b = OWNER_ROOM_WALK_BOUNDS;
  assert.equal(isInsideOwnerRoomBounds(OWNER_ROOM_DESK_CHAIR.x, OWNER_ROOM_DESK_CHAIR.z), true);
  assert.equal(isInsideOwnerRoomBounds(OWNER_ROOM_DESK_STAND.x, OWNER_ROOM_DESK_STAND.z), true);
  assert.ok(OWNER_ROOM_DESK_STAND.x > b.minX && OWNER_ROOM_DESK_STAND.x < b.maxX);
  assert.ok(OWNER_ROOM_DESK_STAND.z > b.minZ && OWNER_ROOM_DESK_STAND.z < b.maxZ);
  // Dudukan menghadap meja (yaw π = menghadap -z) & titik bangkit ada di belakang kursi (menjauhi meja).
  assert.equal(OWNER_ROOM_DESK_CHAIR.facingYaw, Math.PI);
  assert.ok(OWNER_ROOM_DESK_STAND.z > OWNER_ROOM_DESK_CHAIR.z);
  assert.equal(isAtOwnerDeskChair(OWNER_ROOM_DESK_CHAIR.x, OWNER_ROOM_DESK_CHAIR.z), true);
  assert.equal(isAtOwnerDeskChair(OWNER_ROOM_DESK_STAND.x, OWNER_ROOM_DESK_STAND.z), false);
});

function createDeskHostFixture() {
  let sitting = false;
  let sitCalls = 0;
  const modals: Array<{ title: string; html: string }> = [];
  const scheduled: { current: { run: () => void; delayMs: number; cancelled: boolean } | null } = {
    current: null,
  };
  const host: OwnerRoomDeskHost = {
    currentState: () => createInitialState(),
    openModal: (title, html) => {
      modals.push({ title, html });
    },
    closeModal: () => {},
    openHomeUpgrades: () => {},
    sitOnDeskChair: () => {
      sitCalls += 1;
      sitting = true;
    },
    isSittingOnDeskChair: () => sitting,
    schedule: (callback, delayMs) => {
      const entry = { run: callback, delayMs, cancelled: false };
      scheduled.current = entry;
      return () => {
        entry.cancelled = true;
      };
    },
  };
  return {
    host,
    modals,
    setSitting: (value: boolean) => {
      sitting = value;
    },
    sitCalls: () => sitCalls,
    runScheduled: () => {
      const entry = scheduled.current;
      scheduled.current = null;
      if (entry && !entry.cancelled) entry.run();
      return entry;
    },
  };
}

test('Rumah Juragan: baca buku catatan duduk di kursi dulu, baru popup buku terbuka', () => {
  cancelOwnerRoomDeskRead();
  const fx = createDeskHostFixture();
  performOwnerRoomDeskInteraction(fx.host);
  // Belum duduk → animasi duduk dimulai, popup belum terbuka.
  assert.equal(fx.sitCalls(), 1);
  assert.equal(fx.modals.length, 0);
  const entry = fx.runScheduled();
  assert.equal(entry?.delayMs, OWNER_ROOM_READ_SIT_DELAY_MS);
  // Setelah animasi duduk selesai → popup buku terbuka.
  assert.equal(fx.modals.length, 1);
  assert.match(fx.modals[0].title, /Buku Catatan Juragan/);
  assert.match(fx.modals[0].html, /Tutup Buku/);

  // Sudah duduk di kursi meja → popup langsung terbuka tanpa animasi duduk ulang.
  performOwnerRoomDeskInteraction(fx.host);
  assert.equal(fx.sitCalls(), 1);
  assert.equal(fx.modals.length, 2);

  // Setelah bangkit dari kursi (popup ditutup), baca lagi beranimasi duduk dulu.
  fx.setSitting(false);
  performOwnerRoomDeskInteraction(fx.host);
  assert.equal(fx.sitCalls(), 2);
  assert.equal(fx.modals.length, 2);
  fx.runScheduled();
  assert.equal(fx.modals.length, 3);
});

test('Rumah Juragan: jadwal buka buku bisa dibatalkan / dipercepat saat duduk masih animasi', () => {
  cancelOwnerRoomDeskRead();
  const fx = createDeskHostFixture();
  performOwnerRoomDeskInteraction(fx.host);
  cancelOwnerRoomDeskRead();
  fx.runScheduled();
  assert.equal(fx.modals.length, 0, 'jadwal yang dibatalkan tidak membuka popup');

  cancelOwnerRoomDeskRead();
  const fx2 = createDeskHostFixture();
  performOwnerRoomDeskInteraction(fx2.host);
  // Tekan lagi sebelum animasi selesai → popup langsung terbuka, jadwal lama dibatalkan.
  performOwnerRoomDeskInteraction(fx2.host);
  assert.equal(fx2.modals.length, 1);
  fx2.runScheduled();
  assert.equal(fx2.modals.length, 1);
});
