import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OWNER_BED_SLEEP_POSE,
  SLEEP_BREATH_PERIOD_SEC,
  SLEEP_BREATH_RISE,
  SLEEP_CLIMB_SEC,
  SLEEP_LIE_SEC,
  SLEEP_TOTAL_SEC,
  writeSleepCutscenePose,
  type SleepCutscenePose,
} from '../src/game/core/sleepCutscene.ts';
import {
  OWNER_ROOM_BED_LOCAL,
  OWNER_ROOM_ORIGIN_X,
  OWNER_ROOM_ORIGIN_Z,
} from '../src/game/core/ownerRoom.ts';

function newPose(): SleepCutscenePose {
  return { x: 0, y: 0, z: 0, yaw: 0, lieAngle: 0, lieBlend: 0, breath: 0, progress: 0, done: false };
}

test('tidur di kasur: Juragan tidur beberapa detik sebelum bangun (ganti hari)', () => {
  assert.ok(SLEEP_CLIMB_SEC > 0, 'ada animasi naik ke kasur');
  assert.ok(SLEEP_LIE_SEC >= 2.5 && SLEEP_LIE_SEC <= 5, 'tidur beberapa detik, bukan sekilas');
  assert.equal(SLEEP_TOTAL_SEC, SLEEP_CLIMB_SEC + SLEEP_LIE_SEC);
});

test('tidur di kasur: pose awal berdiri, pose akhir rebah telentang di kasur', () => {
  const pose = newPose();
  const startX = 1.4;
  const startZ = -8.2;
  writeSleepCutscenePose(pose, 0, startX, 0, startZ, Math.PI);
  assert.equal(pose.x, startX);
  assert.equal(pose.z, startZ);
  assert.equal(pose.y, 0);
  assert.ok(Math.abs(pose.lieAngle) < 1e-9, 'belum rebah saat mulai');
  assert.equal(pose.yaw, Math.PI);
  assert.equal(pose.lieBlend, 0);
  assert.equal(pose.progress, 0);
  assert.equal(pose.done, false);

  // Waktu tidak valid tidak boleh merusak pose (dianggap detik ke-0).
  writeSleepCutscenePose(pose, Number.NaN, startX, 0, startZ, Math.PI);
  assert.equal(pose.x, startX);
  assert.equal(pose.done, false);

  writeSleepCutscenePose(pose, SLEEP_TOTAL_SEC, startX, 0, startZ, Math.PI);
  assert.equal(pose.done, true);
  assert.equal(pose.progress, 1);
  assert.equal(pose.lieBlend, 1);
  assert.ok(Math.abs(pose.x - OWNER_BED_SLEEP_POSE.x) < 1e-6);
  assert.ok(Math.abs(pose.z - OWNER_BED_SLEEP_POSE.z) < 1e-6);
  assert.ok(Math.abs(pose.y - OWNER_BED_SLEEP_POSE.y) < 1e-6);
  assert.equal(pose.lieAngle, OWNER_BED_SLEEP_POSE.lieAngle);
  assert.ok(Math.abs(pose.yaw) < 1e-6, 'yaw 0 = telentang menghadap langit');
  assert.ok(Math.abs(pose.breath) < 1e-6);
});

test('tidur di kasur: pose berbaring berada di atas kasur & kepala di bantal', () => {
  const bedX = OWNER_ROOM_ORIGIN_X + OWNER_ROOM_BED_LOCAL.x;
  const bedZ = OWNER_ROOM_ORIGIN_Z + OWNER_ROOM_BED_LOCAL.z;
  assert.equal(OWNER_BED_SLEEP_POSE.x, bedX, 'badan di tengah kasur');
  assert.ok(
    OWNER_BED_SLEEP_POSE.z > bedZ && OWNER_BED_SLEEP_POSE.z < bedZ + 1.04,
    'telapak kaki di ujung kasur'
  );
  assert.ok(
    OWNER_BED_SLEEP_POSE.y > 0.6 && OWNER_BED_SLEEP_POSE.y < 0.95,
    'badan berbaring di permukaan kasur'
  );
  // Kepala (±1,52 m dari telapak kaki) mendarat di bantal kasur (z lokal kasur -0,74).
  const headZ = OWNER_BED_SLEEP_POSE.z - 1.52;
  assert.ok(Math.abs(headZ - (bedZ - 0.74)) < 0.1, 'kepala di bantal');
});

test('tidur di kasur: lompatan naik ke kasur melengkung lalu rebah & bernapas', () => {
  const pose = newPose();
  const startX = -0.5;
  const startZ = -8.0;
  let maxY = -Infinity;
  for (let i = 0; i <= 40; i++) {
    writeSleepCutscenePose(pose, (SLEEP_CLIMB_SEC * i) / 40, startX, 0, startZ, Math.PI);
    if (pose.y > maxY) maxY = pose.y;
  }
  assert.ok(maxY > OWNER_BED_SLEEP_POSE.y + 0.1, 'ada lompatan kecil sebelum mendarat di kasur');
  assert.ok(Math.abs(pose.x - OWNER_BED_SLEEP_POSE.x) < 1e-6);
  assert.ok(Math.abs(pose.z - OWNER_BED_SLEEP_POSE.z) < 1e-6);
  assert.ok(Math.abs(pose.y - OWNER_BED_SLEEP_POSE.y) < 1e-6);
  assert.equal(pose.lieAngle, OWNER_BED_SLEEP_POSE.lieAngle);
  assert.ok(Math.abs(pose.yaw) < 1e-6);
  assert.equal(pose.done, false, 'belum selesai tepat setelah naik ke kasur');

  // Napas saat berbaring: badan naik-turun pelan mengikuti siklus napas.
  writeSleepCutscenePose(
    pose,
    SLEEP_CLIMB_SEC + SLEEP_BREATH_PERIOD_SEC / 4,
    startX,
    0,
    startZ,
    Math.PI
  );
  assert.ok(pose.breath > 0.99, 'menarik napas');
  assert.ok(Math.abs(pose.y - (OWNER_BED_SLEEP_POSE.y + SLEEP_BREATH_RISE)) < 1e-6);
  writeSleepCutscenePose(
    pose,
    SLEEP_CLIMB_SEC + (SLEEP_BREATH_PERIOD_SEC * 3) / 4,
    startX,
    0,
    startZ,
    Math.PI
  );
  assert.ok(pose.breath < -0.99, 'menghembuskan napas');
  assert.ok(Math.abs(pose.y - (OWNER_BED_SLEEP_POSE.y - SLEEP_BREATH_RISE)) < 1e-6);
});

test('tidur di kasur: animasi selesai tepat di SLEEP_TOTAL_SEC lalu bangun', () => {
  const pose = newPose();
  writeSleepCutscenePose(pose, SLEEP_TOTAL_SEC - 0.01, -0.5, 0, -8.0, Math.PI);
  assert.equal(pose.done, false);
  assert.ok(pose.progress < 1);

  writeSleepCutscenePose(pose, SLEEP_TOTAL_SEC + 3, -0.5, 0, -8.0, Math.PI);
  assert.equal(pose.done, true);
  assert.equal(pose.progress, 1);
  assert.ok(Math.abs(pose.x - OWNER_BED_SLEEP_POSE.x) < 1e-6);
  assert.ok(Math.abs(pose.z - OWNER_BED_SLEEP_POSE.z) < 1e-6);
  assert.ok(Math.abs(pose.y - OWNER_BED_SLEEP_POSE.y) <= SLEEP_BREATH_RISE + 1e-6);
  assert.equal(pose.lieAngle, OWNER_BED_SLEEP_POSE.lieAngle);
});
