import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { YARD_DECOR_CATALOG } from '../src/data/data.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { renderRenovasiApp } from '../src/ui/phone/shopTab.ts';
import {
  buildTerraceWallClock,
  normalizeClockHour,
  updateTerraceWallClock,
  wallClockHourAngle,
  wallClockMinuteAngle,
  wallClockMinuteOfDay,
  WALL_CLOCK_DEPTH,
  WALL_CLOCK_X,
  WALL_CLOCK_Y,
  WALL_CLOCK_Z,
} from '../src/world/terraceWallClock.ts';

const TAU = Math.PI * 2;

function yardDecorButtonHtml(html: string, id: string): string {
  const start = html.indexOf(`<button data-yard-decor="${id}"`);
  assert.ok(start >= 0, `tombol dekor ${id} ada di kartu Toko`);
  const end = html.indexOf('</button>', start);
  assert.ok(end >= 0, `tombol dekor ${id} tertutup rapi`);
  return html.slice(start, end + '</button>'.length);
}

test('jarum jam & menit mengikuti jam in-game 0–24', () => {
  assert.equal(normalizeClockHour(0), 0);
  assert.equal(normalizeClockHour(12), 12);
  assert.equal(normalizeClockHour(24), 0);
  assert.equal(normalizeClockHour(-6), 18);
  assert.equal(normalizeClockHour(26.5), 2.5);

  assert.equal(wallClockMinuteOfDay(0), 0);
  assert.equal(wallClockMinuteOfDay(12), 720);
  assert.equal(wallClockMinuteOfDay(24), 0);
  assert.equal(wallClockMinuteOfDay(-0.5), 1410);

  // Satu putaran penuh jarum jam per 24 jam in-game (angka 0 di atas, searah jarum jam).
  assert.ok(Math.abs(wallClockHourAngle(0)) < 1e-9);
  assert.ok(Math.abs(wallClockHourAngle(6) - TAU / 4) < 1e-9);
  assert.ok(Math.abs(wallClockHourAngle(12) - TAU / 2) < 1e-9);
  assert.ok(Math.abs(wallClockHourAngle(18) - (TAU * 3) / 4) < 1e-9);
  assert.ok(Math.abs(wallClockHourAngle(24)) < 1e-9);
  assert.ok(wallClockHourAngle(23.5) > wallClockHourAngle(18));
  assert.ok(wallClockHourAngle(0.5) > 0);

  // Jarum menit: satu putaran per jam in-game.
  assert.ok(Math.abs(wallClockMinuteAngle(7)) < 1e-9);
  assert.ok(Math.abs(wallClockMinuteAngle(7.25) - TAU / 4) < 1e-9);
  assert.ok(Math.abs(wallClockMinuteAngle(7.5) - TAU / 2) < 1e-9);
  assert.ok(Math.abs(wallClockMinuteAngle(7 + 59 / 60) - (TAU * 59) / 60) < 1e-6);
  // Menit bergerak tiap menit in-game, jam ikut maju pelan.
  assert.ok(wallClockMinuteAngle(15.1) > wallClockMinuteAngle(15));
  assert.ok(wallClockHourAngle(15.1) > wallClockHourAngle(15));
});

test('jam dinding dibuat sekali di dinding teras & jarum hanya diputar saat menit berubah', () => {
  const scene = new THREE.Group();
  const refs = buildTerraceWallClock(scene);

  assert.equal(refs.group.parent, scene);
  assert.equal(refs.group.name, 'kos-terrace-wall-clock');
  assert.equal(refs.group.position.x, WALL_CLOCK_X);
  assert.equal(refs.group.position.y, WALL_CLOCK_Y);
  assert.equal(refs.group.position.z, WALL_CLOCK_Z);
  assert.equal(refs.group.visible, false, 'tersembunyi sebelum dibeli di Toko');
  assert.equal(refs.hourHand.parent, refs.group);
  assert.equal(refs.minuteHand.parent, refs.group);
  assert.equal(refs.hourHand.material, refs.handMat, 'kedua jarum berbagi satu material');
  assert.equal(refs.minuteHand.material, refs.handMat);
  assert.notEqual(refs.hourHand.geometry, refs.minuteHand.geometry);
  const face = refs.group.getObjectByName('terrace-wall-clock-face') as THREE.Mesh | undefined;
  assert.ok(face, 'dial jam ada di grup');
  assert.ok(face.position.z > WALL_CLOCK_DEPTH / 2, 'dial di depan casing');
  assert.ok(refs.hourHand.position.z > face.position.z, 'jarum di depan dial');
  assert.ok(refs.minuteHand.position.z > refs.hourHand.position.z, 'jarum menit di depan jarum jam');
  // Tanpa canvas (lingkungan node) dial tetap ada tapi tanpa tekstur.
  assert.equal(refs.faceTexture, null);
  assert.equal(refs.lastMinute, -1);

  // Sebelum dibeli: tetap tersembunyi & jarum belum diputar.
  updateTerraceWallClock(refs, 12, false);
  assert.equal(refs.group.visible, false);
  assert.equal(refs.lastMinute, -1);
  assert.equal(refs.hourHand.rotation.z, 0);

  // Sudah dibeli: jam muncul & jarum langsung diputar sesuai jam.
  updateTerraceWallClock(refs, 12, true);
  assert.equal(refs.group.visible, true);
  assert.equal(refs.lastMinute, 720);
  assert.ok(Math.abs(refs.hourHand.rotation.z + TAU / 2) < 1e-9, 'jam 12 menunjuk ke bawah');
  assert.ok(Math.abs(refs.minuteHand.rotation.z) < 1e-9, 'menit 0 menunjuk ke atas');

  // Menit in-game sama: jarum tidak diputar ulang (hemat kerja per frame).
  const hourZ = refs.hourHand.rotation.z;
  const minuteZ = refs.minuteHand.rotation.z;
  updateTerraceWallClock(refs, 12);
  assert.equal(refs.hourHand.rotation.z, hourZ);
  assert.equal(refs.minuteHand.rotation.z, minuteZ);
  updateTerraceWallClock(refs, 12 + 0.0007);
  assert.equal(refs.hourHand.rotation.z, hourZ, 'masih menit yang sama');
  assert.equal(refs.minuteHand.rotation.z, minuteZ);

  // Menit in-game berubah: jarum menit melompat satu menit, jarum jam maju sedikit.
  updateTerraceWallClock(refs, 12 + 5 / 60);
  assert.equal(refs.lastMinute, 725);
  assert.ok(Math.abs(refs.minuteHand.rotation.z + (TAU * 5) / 60) < 1e-6);
  assert.ok(refs.hourHand.rotation.z < hourZ, 'jarum jam maju searah jarum jam');
  assert.ok(Math.abs(refs.hourHand.rotation.z + wallClockHourAngle(12 + 5 / 60)) < 1e-9);
  assert.ok(Math.abs(hourZ + wallClockHourAngle(12)) < 1e-9);

  // Aman tanpa refs.
  updateTerraceWallClock(null, 3);
});

test('jam dinding dijual di Toko setelah seluruh Blok A & Blok B dibangun', () => {
  const item = YARD_DECOR_CATALOG.find((d) => d.id === 'jam_dinding');
  assert.ok(item, 'jam dinding ada di katalog dekor Toko');
  assert.ok(item.price > 0);
  assert.equal(item.unlockLevel, 1);
  assert.equal(item.requiredUpgrade, 'blok_b_lantai_2');
  assert.ok(item.name.length > 0 && item.description.length > 0);

  const st = createInitialState();
  st.money = 5_000_000;
  st.upgrades.blok_b_lantai_2 = false;
  const view = {
    shopCategory: 'dekor_cat' as const,
    shopRoomIdx: 0,
    renovasiFilter: 'taman' as const,
    showShopGuide: false,
  };
  const lockedHtml = renderRenovasiApp(st, view);
  assert.match(lockedHtml, /Syarat: Bangun Lantai 2 Blok B/);
  const lockedBtn = yardDecorButtonHtml(lockedHtml, 'jam_dinding');
  assert.match(lockedBtn, /disabled/);
  assert.match(lockedBtn, /Terkunci/);
  assert.doesNotMatch(lockedBtn, /Rp 60\.000/);

  st.upgrades.blok_b_lantai_2 = true;
  const unlockedBtn = yardDecorButtonHtml(renderRenovasiApp(st, view), 'jam_dinding');
  assert.doesNotMatch(unlockedBtn, /disabled/);
  assert.match(unlockedBtn, /Rp 60\.000/);

  // Sudah dibeli: kartu Toko berubah "Terpasang".
  st.yardDecor = { jam_dinding: true };
  const ownedBtn = yardDecorButtonHtml(renderRenovasiApp(st, view), 'jam_dinding');
  assert.match(ownedBtn, /Terpasang/);
  assert.match(ownedBtn, /disabled/);
});
