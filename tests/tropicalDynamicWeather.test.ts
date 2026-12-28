import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { weatherAtHour, buildWeatherForecast } from '../src/game/core/weatherApp.ts';
import { tickGameClockState, type GameClockTickHost } from '../src/game/core/gameClockTick.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { DrySeasonLitter } from '../src/world/drySeasonLitter.ts';
import { RainWetness } from '../src/world/rainWetness.ts';
import { computeDailyUtilityBill } from '../src/game/economy/greenUtilities.ts';

test('prakiraan selaras dengan blok cuaca aktual pada seluruh siklus tropis', () => {
  for (let day = 1; day <= 40; day++) {
    for (let hour = 0; hour < 23; hour++) {
      for (const extreme of [false, true]) {
        const current = weatherAtHour(day, hour, extreme);
        const next = buildWeatherForecast(day, hour, 1, current, extreme)[0];
        assert.equal(next.weather, weatherAtHour(day, hour + 1, extreme));
      }
    }
  }
  for (let hour = 6; hour < 12; hour++) assert.equal(weatherAtHour(1, hour), 'sunny');
});

test('hari yang pernah hujan tetap teringat ketika cuaca berubah menjadi cerah', () => {
  const st = createInitialState();
  st.day = 12;
  st.timeOfDay = 8.9;
  st.weather = 'rain';
  const host: GameClockTickHost = {
    state: st, controls: { isSitting: true }, timeSpeed: 1, laundryPanelOpen: false, buDewiRemindDay: 0,
    spendEnergy() {}, updateHUD() {}, logBankTx() {}, syncAndSave() {}, save() {}, pushWaSimple() {},
    adjustTenantSatisfaction() {}, scaleRewardByLevel: v => v, toast() {},
  };
  tickGameClockState(host, 45);
  assert.equal(st.weather, weatherAtHour(12, 9));
  assert.equal(st.rainOccurredToday, true);
  tickGameClockState(host, 45 * 6);
  assert.equal(st.weather, weatherAtHour(12, 15));
  assert.equal(st.rainOccurredToday, true);
});

test('daun kemarau hanya satu draw instanced tanpa bayangan atau tekstur baru', () => {
  const parent = new THREE.Group();
  const litter = new DrySeasonLitter(parent, [[0, 0, 0], [2, 0, 0], [4, 0, 0]]);
  assert.equal(parent.children.length, 1);
  assert.equal(litter.mesh.count, 24);
  assert.equal(litter.mesh.geometry.attributes.position.count / 3 * litter.mesh.count, 96);
  assert.equal(litter.mesh.castShadow, false);
  litter.sync(11, 'sunny', true);
  assert.equal(litter.mesh.visible, true);
  litter.sync(11, 'rain', true);
  assert.equal(litter.mesh.visible, false);
  litter.sync(31, 'sunny', true);
  assert.equal(litter.mesh.visible, false);
  litter.sync(11, 'sunny', false);
  assert.equal(litter.mesh.visible, false);
});

test('genangan menghilang saat efek cuaca OFF tanpa mematikan kelembapan material', () => {
  const wetness = new RainWetness();
  const road = new THREE.MeshStandardMaterial();
  wetness.setEnabled(false);
  wetness.update(2, true, { road, yard: null, yardB: null, exterior: [] });
  assert.equal(wetness.puddlesGroup.visible, false);
  assert.ok(road.roughness < 0.9);
  wetness.setEnabled(true);
  wetness.update(2, true, { road, yard: null, yardB: null, exterior: [] });
  assert.equal(wetness.puddlesGroup.visible, true);
  wetness.dispose();
});

test('tambahan biaya air kemarau hanya berlaku pada kamar berpenghuni', () => {
  const state = createInitialState();
  // Simulasi satu kamar terisi untuk perhitungan utilitas, tanpa memerlukan NPC.
  state.rooms[0].tenant = { name: 'Uji' } as NonNullable<typeof state.rooms[0]['tenant']>;
  state.day = 1;
  const wet = computeDailyUtilityBill(state);
  state.day = 11;
  const dry = computeDailyUtilityBill(state);
  assert.equal(dry.rawWater - wet.rawWater, 150);
  assert.equal(dry.rawElectricity, wet.rawElectricity);
});
