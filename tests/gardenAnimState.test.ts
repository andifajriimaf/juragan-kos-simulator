import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GARDEN_ANIM_DURATIONS,
  cancelGardenAnim,
  computeGardenCrouchOffset,
  computeSproutPopScale,
  computeWateringSweep,
  createGardenAnimState,
  startGardenAnim,
  stepGardenAnim,
} from '../src/game/sideZone/gardenAnimState.ts';

test('gardenAnimState: durasi tanam/siram/panen ringkas (1.1-1.4 detik) & selesai otomatis', () => {
  for (const kind of ['plant', 'water', 'harvest'] as const) {
    const dur = GARDEN_ANIM_DURATIONS[kind];
    assert.ok(dur >= 1.1 && dur <= 1.4, `durasi ${kind} harus 1.1-1.4s (got ${dur})`);

    const st = createGardenAnimState();
    startGardenAnim(st, kind, -5.2, -0.4, 0, 0x4ade80, -5.2, 1.0);
    assert.equal(st.active, true);
    assert.equal(st.kind, kind);

    // Langkah-langkah kecil 0.05s sampai selesai
    let lastT = 0;
    let finished = false;
    for (let i = 0; i < 40; i++) {
      const t = stepGardenAnim(st, 0.05, -5.2, 1.0);
      if (t < 0) {
        finished = true;
        break;
      }
      assert.ok(t >= lastT && t <= 1);
      lastT = t;
    }
    assert.equal(finished, true);
    assert.equal(st.active, false);
    assert.equal(st.kind, null);
  }
});

test('gardenAnimState: otomatis batal jika pemain berjalan menjauh agar kontrol tidak terkunci', () => {
  const st = createGardenAnimState();
  startGardenAnim(st, 'water', 1.6, -0.4, 1, 0x38bdf8, 1.6, 1.0);

  // Dalam masa jeda awal (< 0.2s), belum batal
  assert.ok(stepGardenAnim(st, 0.1, 1.6, 1.0) >= 0);
  assert.equal(st.active, true);

  // Setelah > 0.2s, pemain jalan > 0.25m -> langsung batal aman
  stepGardenAnim(st, 0.15, 1.6, 1.0);
  const tAfterMove = stepGardenAnim(st, 0.05, 2.3, 1.0);
  assert.equal(tAfterMove, -1);
  assert.equal(st.active, false);

  // cancelGardenAnim manual juga bersih
  startGardenAnim(st, 'plant', 0, 0, 0, 0x4ade80);
  cancelGardenAnim(st);
  assert.equal(st.active, false);
  assert.equal(st.plotIndex, -1);
});

test('gardenAnimState: kurva crouch, sapuan gembor air, dan pop-in tunas bibit mulus', () => {
  // Crouch turun di tengah animasi & kembali 0 di awal/akhir
  assert.equal(computeGardenCrouchOffset('plant', 0), 0);
  assert.ok(computeGardenCrouchOffset('plant', 0.5) < -0.18);
  assert.ok(Math.abs(computeGardenCrouchOffset('plant', 1)) < 1e-6);

  // Sapuan gembor air miring saat menyiram & tegak di awal/akhir
  assert.equal(computeWateringSweep(0).tiltRad, 0);
  assert.ok(computeWateringSweep(0.5).tiltRad > 0.45);
  assert.ok(Math.abs(computeWateringSweep(0.2).sweepX) > 0.5);

  // Tunas bibit kecil sebelum t=0.35 lalu membesar mulus menuju 1.0
  assert.equal(computeSproutPopScale(0.2), 0.05);
  assert.ok(computeSproutPopScale(0.7) > 0.5);
  assert.ok(Math.abs(computeSproutPopScale(1) - 1) < 0.02);
});

test('getDockWalkableY: dermaga mancing bisa dinaiki mulus lewat ramp (both road ramps)', async () => {
  const { DOCK_DECK_Y, getDockWalkableY } = await import('../src/game/sideZone/gardenAnimState.ts');
  assert.equal(getDockWalkableY(3.5, -2.2), 0);
  const midRampY = getDockWalkableY(8, -25.85);
  assert.ok(midRampY > 0.1 && midRampY < DOCK_DECK_Y);
  assert.equal(getDockWalkableY(8, -2.2), DOCK_DECK_Y);
  assert.equal(getDockWalkableY(5.8, -5.0), 0);
  assert.ok(getDockWalkableY(8,4.45) > .1 && getDockWalkableY(8,4.45)<DOCK_DECK_Y);
  assert.equal(getDockWalkableY(8,5),0);
});
