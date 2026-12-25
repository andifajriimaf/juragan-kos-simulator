import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FISHING_CAST_DURATION_MS,
  FISHING_CAST_DURATION_SEC,
  FISHING_CAST_LAND_P,
  FISHING_CAST_RELEASE_P,
  fishingCastRaise,
  fishingCastRodBend,
  fishingCastRodPitch,
  fishingCastSwing,
} from '../src/game/sideZone/fishingCastAnim.ts';

describe('fishingCastAnim (lempar joran ala Harvest Moon)', () => {
  it('durasi & titik lepas/pelampung mendarat sinkron dan aman di luar rentang 0..1', () => {
    assert.equal(FISHING_CAST_DURATION_MS, Math.round(FISHING_CAST_DURATION_SEC * 1000));
    assert.ok(FISHING_CAST_DURATION_SEC >= 0.8 && FISHING_CAST_DURATION_SEC <= 1.2);
    assert.ok(FISHING_CAST_RELEASE_P > 0.3 && FISHING_CAST_RELEASE_P < FISHING_CAST_LAND_P);
    assert.ok(FISHING_CAST_LAND_P <= 1);
    for (const p of [-1, 0, 0.5, 1, 2, Number.NaN]) {
      for (const fn of [fishingCastRaise, fishingCastSwing, fishingCastRodPitch, fishingCastRodBend]) {
        assert.ok(Number.isFinite(fn(p)));
      }
    }
  });

  it('ancang-ancang mengangkat joran lalu pecut ke depan dan redam ke pose menunggu', () => {
    // Awal: joran di depan, belum terangkat & belum dipecut.
    assert.equal(fishingCastRaise(0), 0);
    assert.equal(fishingCastSwing(0), 0);
    // Puncak angkat: raise = 1, joran condong ke belakang (pitch positif).
    assert.ok(fishingCastRaise(0.34) > 0.99);
    assert.ok(fishingCastRodPitch(0.34) > 0.5);
    // Puncak pecut: swing = 1, joran terulur ke depan (pitch negatif).
    assert.ok(fishingCastSwing(0.56) > 0.99);
    assert.ok(fishingCastRodPitch(0.56) < -1.1);
    // Saat tali dilepas, joran sudah melewati ayunan penuh ke depan.
    assert.ok(fishingCastRodPitch(FISHING_CAST_RELEASE_P) < -0.3);
    // Akhir: kembali tenang menggenggam joran menghadap danau.
    assert.ok(fishingCastRaise(1) < 0.01);
    assert.ok(fishingCastSwing(1) < 0.01);
    assert.ok(fishingCastRodPitch(1) < -0.85 && fishingCastRodPitch(1) > -1.0);
    assert.ok(Math.abs(fishingCastRodBend(1)) < 0.12);
    // Jumlah raise + swing selalu <= 1 agar pose karakter selalu campuran konveks (tanpa lompatan pose).
    for (let i = 0; i <= 20; i++) {
      const p = i / 20;
      assert.ok(fishingCastRaise(p) + fishingCastSwing(p) <= 1.0001);
    }
  });
});
