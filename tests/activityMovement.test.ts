import test from 'node:test';
import assert from 'node:assert/strict';
import { isPlayerActivityActive } from '../src/ui/playerActivity.ts';
import { createGardenAnimState, startGardenAnim, stepGardenAnim } from '../src/game/sideZone/gardenAnimState.ts';
import { isStationaryGesture } from '../src/world/characters/stationaryGesture.ts';
import {
  beginHudActivity, createHudActivitySnapshot, endHudActivity, isTimedActivityActive, readTimedActivity,
} from '../src/ui/hud/activityProgress.ts';

test('aksi fisik menahan langkah, sapaan dan ekspresi tidak', () => {
  for (const gesture of ['knock', 'repair', 'router', 'bulb', 'drop', 'sweep', 'water', 'sip', 'serve_coffee', 'pet'] as const) {
    assert.equal(isStationaryGesture(gesture), true, gesture);
  }
  for (const gesture of [null, undefined, 'celebrate', 'wave', 'shake', 'nod'] as const) {
    assert.equal(isStationaryGesture(gesture), false, String(gesture));
  }
});

test('pekerjaan berdurasi selesai tepat waktu meski HUD tersembunyi, dan Lewati langsung melepas kunci', t => {
  t.after(endHudActivity);
  const snap = createHudActivitySnapshot();
  beginHudActivity('Memasang', 1.5, 100);
  assert.equal(isTimedActivityActive(1599), true);
  assert.equal(isTimedActivityActive(1600), false);
  readTimedActivity(1600, snap);
  assert.equal(snap.active, false);
  beginHudActivity('Mengecat', 4, 1600);
  assert.equal(isTimedActivityActive(1600), true);
  endHudActivity();
  assert.equal(isTimedActivityActive(1601), false);
});

test('gerak mengikuti animasi kebun di zona aktif hingga semua pekerjaan selesai', () => {
  const anim = createGardenAnimState();
  const lot = { get gardenActionActive() { return anim.active; } };
  let working = false;
  const world = { isPlayerMovementLocked: () => working };
  for (const kind of ['hoe', 'plant', 'water', 'harvest'] as const) {
    startGardenAnim(anim, kind, 1, 2, 0, 0);
    assert.equal(isPlayerActivityActive(world, null), false);
    stepGardenAnim(anim, 0);
    assert.equal(isPlayerActivityActive(world, lot), true);
    for (let i = 0; i < 20 && anim.active; i++) {
      assert.equal(isPlayerActivityActive(world, lot), true);
      stepGardenAnim(anim, 0.1);
    }
    assert.equal(isPlayerActivityActive(world, lot), false);
  }
  working = true;
  assert.equal(isPlayerActivityActive(world, lot), true);
  working = false;
  assert.equal(isPlayerActivityActive(world, lot), false);
});
