import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { GameState, RoomState } from '../src/types.ts';
import { createInitialState, createRoom } from '../src/game/save/saveState.ts';
import { OWNER_ROOM_ENTRY, OWNER_ROOM_EXTERIOR_SPAWN } from '../src/game/core/ownerRoom.ts';
import { isUnderRoofInBounds } from '../src/world/roomNavigation.ts';
import { WeatherSkySystem, type UmbrellaRig, type WeatherSkyHost } from '../src/world/weatherSkySystem.ts';

interface UmbrellaLog {
  show: boolean;
  color?: number;
}

function makeTenantRig(x: number, y: number, z: number, visible = true): { rig: UmbrellaRig; log: UmbrellaLog[] } {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.visible = visible;
  const log: UmbrellaLog[] = [];
  const rig: UmbrellaRig = {
    group,
    setUmbrella(show: boolean, color?: number) {
      log.push({ show, color });
    },
  };
  return { rig, log };
}

function makeWeatherHost(
  tenantRigs: (UmbrellaRig | null)[],
  playerRig: UmbrellaRig | null = null
): WeatherSkyHost {
  const emptyCustomers = new Map<string, { root: THREE.Object3D; rig?: UmbrellaRig | null }>();
  const host = {
    scene: new THREE.Scene(),
    rain: { group: new THREE.Group(), update: () => {} },
    rainWetness: { update: () => {} },
    snowGroup: new THREE.Group(),
    snowCoverGroup: new THREE.Group(),
    streetWalkers: [],
    laundryCustomerVisuals: emptyCustomers,
    departingLaundryCustomers: [],
    warungCustomerVisuals: emptyCustomers,
    departingWarungCustomers: [],
    prospectiveRig: null,
    departingProspective: null,
    movingInTenant: null,
    ojolRig: null,
    departingOjol: null,
    nightGuestRig: null,
    departingNightGuest: null,
    playerRig,
    rooms: tenantRigs.map((tenantRig) => ({ tenantRig })),
    isUnderRoof: (x: number, y: number, z: number, st: GameState) =>
      isUnderRoofInBounds(x, y, z, {
        blockBActive: Boolean(st.upgrades.lahan_baru),
        sideBusiness: st.sideBusiness,
        laundryLuxury: Boolean(st.upgrades.laundry_mewah),
      }),
    updateConstructionAnimation: () => {},
    markShadowDirty: () => {},
  };
  return host as unknown as WeatherSkyHost;
}

function setTenant(room: RoomState, name: string, activity: string): void {
  room.tenant = { name, activity } as unknown as NonNullable<RoomState['tenant']>;
}

test('payung penghuni kos mengikuti posisi di luar atap, bukan status aktivitasnya', () => {
  const st = createInitialState();
  st.weather = 'rain';
  st.rooms.push(createRoom(104, 1, 'A', false, false));
  st.rooms.push(createRoom(105, 1, 'A', false, false));

  // Aktivitas 'out' tapi rig masih berjalan di luar gerbang -> wajib payung.
  const gateOut = makeTenantRig(0, 0.13, 6.92);
  setTenant(st.rooms[0], 'Budi', 'out');
  // Aktivitas 'in_room' tapi sedang berjalan pulang di halaman -> wajib payung.
  const walkingHome = makeTenantRig(-2.2, 0, 3.4);
  setTenant(st.rooms[1], 'Sari', 'in_room');
  // Duduk di dalam kamar -> di bawah atap, tidak perlu payung.
  const insideRoom = makeTenantRig(-4.44, 0.16, -7.05);
  setTenant(st.rooms[2], 'Rina', 'in_room');
  // Aktivitas 'chatting_yard' di teras beratap (z = -1.85) -> tidak perlu payung.
  const veranda = makeTenantRig(-3.35, 0.145, -1.85);
  setTenant(st.rooms[3], 'Andi', 'chatting_yard');
  // Sedang 'out' dan rig disembunyikan (sudah pergi jauh) -> tidak perlu payung.
  const hidden = makeTenantRig(0, 0.13, 6.92, false);
  setTenant(st.rooms[4], 'Dewi', 'out');

  const host = makeWeatherHost([gateOut.rig, walkingHome.rig, insideRoom.rig, veranda.rig, hidden.rig]);
  const system = new WeatherSkySystem();
  system.updateWeather(host, 1 / 60, st, new THREE.Vector3(0, 0, 0));

  const lastShow = (log: UmbrellaLog[]) => log[log.length - 1]?.show;
  assert.equal(lastShow(gateOut.log), true, 'penghuni yang berjalan keluar gerbang harus memakai payung');
  assert.equal(lastShow(walkingHome.log), true, 'penghuni yang berjalan pulang di halaman harus memakai payung');
  assert.equal(lastShow(insideRoom.log), false, 'penghuni di dalam kamar tidak perlu payung');
  assert.equal(lastShow(veranda.log), false, 'penghuni di teras beratap tidak perlu payung');
  assert.equal(lastShow(hidden.log), false, 'rig yang disembunyikan tidak perlu payung');
  assert.equal(gateOut.log[gateOut.log.length - 1]?.color, 0xec4899);

  // Saat hujan berhenti, semua payung langsung dilepas.
  st.weather = 'sunny';
  system.updateWeather(host, 1 / 60, st, new THREE.Vector3(0, 0, 0));
  for (const rig of [gateOut, walkingHome, insideRoom, veranda, hidden]) {
    assert.equal(lastShow(rig.log), false);
  }
});

test('payung penghuni Blok B mengikuti atap Blok B saat lahan baru aktif', () => {
  const st = createInitialState();
  st.weather = 'rain';
  st.upgrades.lahan_baru = true;
  st.rooms.push(createRoom(301, 1, 'B', false, false));
  st.rooms.push(createRoom(302, 1, 'B', false, false));

  const blokBVeranda = makeTenantRig(11.15, 0.145, -1.85);
  setTenant(st.rooms[3], 'Tono', 'chatting_yard');
  const blokBYard = makeTenantRig(12.4, 0, 4.45);
  setTenant(st.rooms[4], 'Lila', 'chatting_yard');

  const host = makeWeatherHost([null, null, null, blokBVeranda.rig, blokBYard.rig]);
  const system = new WeatherSkySystem();
  system.updateWeather(host, 1 / 60, st, new THREE.Vector3(0, 0, 0));

  assert.equal(blokBVeranda.log[blokBVeranda.log.length - 1]?.show, false);
  assert.equal(blokBYard.log[blokBYard.log.length - 1]?.show, true);
});

test('payung pemain dilepas saat masuk Rumah Juragan lalu dipakai lagi di luar', () => {
  const st = createInitialState();
  st.weather = 'rain';

  const player = makeTenantRig(OWNER_ROOM_ENTRY.x, OWNER_ROOM_ENTRY.y, OWNER_ROOM_ENTRY.z);
  const host = makeWeatherHost([], player.rig);
  const system = new WeatherSkySystem();

  // Di dalam Rumah Juragan saat hujan: payung diturunkan.
  system.updateWeather(host, 1 / 60, st, player.rig.group.position);
  assert.equal(player.log[player.log.length - 1]?.show, false, 'di dalam rumah tidak perlu payung');

  // Keluar ke gerbang seberang jalan saat hujan: payung dipakai lagi.
  player.rig.group.position.set(OWNER_ROOM_EXTERIOR_SPAWN.x, OWNER_ROOM_EXTERIOR_SPAWN.y, OWNER_ROOM_EXTERIOR_SPAWN.z);
  system.updateWeather(host, 1 / 60, st, player.rig.group.position);
  assert.equal(player.log[player.log.length - 1]?.show, true, 'di luar rumah saat hujan tetap memakai payung');
});
