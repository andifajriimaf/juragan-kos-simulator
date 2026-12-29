import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OWNER_BED_SLEEP_POSE,
  SLEEP_BREATH_PERIOD_SEC,
  SLEEP_BREATH_RISE,
  SLEEP_CLIMB_SEC,
  SLEEP_LIE_SEC,
  SLEEP_RECLINE_SEC,
  SLEEP_SIT_SEC,
  SLEEP_TOTAL_SEC,
  SLEEP_TURN_SEC,
  SLEEP_WALK_SEC,
  writeSleepCutscenePose,
  type SleepCutscenePose,
} from '../src/game/core/sleepCutscene.ts';
import {
  OWNER_ROOM_BED_LOCAL,
  OWNER_ROOM_ORIGIN_X,
  OWNER_ROOM_ORIGIN_Z,
} from '../src/game/core/ownerRoom.ts';

const BED_X = OWNER_ROOM_ORIGIN_X + OWNER_ROOM_BED_LOCAL.x;
const BED_Z = OWNER_ROOM_ORIGIN_Z + OWNER_ROOM_BED_LOCAL.z;
const SIT_END = SLEEP_WALK_SEC + SLEEP_TURN_SEC + SLEEP_SIT_SEC;

function newPose(): SleepCutscenePose {
  return {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    lieAngle: 0,
    sitBlend: 0,
    lieBlend: 0,
    walking: false,
    breath: 0,
    progress: 0,
    done: false,
  };
}

function near(a: number, b: number, eps = 1e-6): boolean {
  return Math.abs(a - b) < eps;
}

test('tidur di kasur: fase masuk kasur & tidur cukup sebelum ganti hari', () => {
  assert.ok(SLEEP_WALK_SEC > 0.3, 'ada waktu berjalan ke tepi kasur');
  assert.ok(SLEEP_TURN_SEC > 0.1, 'ada waktu berputar membelakangi kasur');
  assert.ok(SLEEP_SIT_SEC > 0.3, 'ada waktu duduk di tepi kasur');
  assert.ok(SLEEP_RECLINE_SEC > 0.6, 'ada waktu merebahkan badan perlahan');
  assert.ok(SLEEP_LIE_SEC >= 2.5 && SLEEP_LIE_SEC <= 5, 'tidur beberapa detik, bukan sekilas');
  assert.equal(
    SLEEP_CLIMB_SEC,
    SLEEP_WALK_SEC + SLEEP_TURN_SEC + SLEEP_SIT_SEC + SLEEP_RECLINE_SEC
  );
  assert.equal(SLEEP_TOTAL_SEC, SLEEP_CLIMB_SEC + SLEEP_LIE_SEC);
  assert.ok(SLEEP_BREATH_RISE > 0 && SLEEP_BREATH_RISE <= 0.02, 'napas halus, bukan mengambang');
});

test('tidur di kasur: pose awal berdiri, pose akhir rebah telentang di kasur', () => {
  const pose = newPose();
  const startX = OWNER_ROOM_ORIGIN_X + 1.4;
  const startZ = OWNER_ROOM_ORIGIN_Z + 1.2;
  writeSleepCutscenePose(pose, 0, startX, 0, startZ, Math.PI);
  assert.equal(pose.x, startX);
  assert.equal(pose.z, startZ);
  assert.equal(pose.y, 0);
  assert.ok(Math.abs(pose.lieAngle) < 1e-9, 'belum rebah saat mulai');
  assert.equal(pose.yaw, Math.PI);
  assert.equal(pose.sitBlend, 0);
  assert.equal(pose.lieBlend, 0);
  assert.equal(pose.walking, true, 'mulai dengan berjalan ke kasur');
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
  assert.equal(pose.sitBlend, 0);
  assert.equal(pose.walking, false);
  assert.ok(near(pose.x, OWNER_BED_SLEEP_POSE.x));
  assert.ok(near(pose.z, OWNER_BED_SLEEP_POSE.z));
  assert.ok(near(pose.y, OWNER_BED_SLEEP_POSE.y));
  assert.equal(pose.lieAngle, OWNER_BED_SLEEP_POSE.lieAngle);
  assert.ok(near(pose.yaw, 0), 'yaw 0 = telentang menghadap langit');
  assert.ok(near(pose.breath, 0));
});

test('tidur di kasur: pose berbaring berada di atas kasur & kepala di bantal', () => {
  assert.equal(OWNER_BED_SLEEP_POSE.x, BED_X, 'badan di tengah kasur');
  assert.ok(
    OWNER_BED_SLEEP_POSE.z > BED_Z && OWNER_BED_SLEEP_POSE.z < BED_Z + 1.04,
    'telapak kaki di ujung kasur'
  );
  assert.ok(
    OWNER_BED_SLEEP_POSE.y > 0.6 && OWNER_BED_SLEEP_POSE.y < 0.95,
    'badan berbaring di permukaan kasur'
  );
  // Kepala (±1,52 m dari telapak kaki) mendarat di bantal kasur (z lokal kasur -0,74).
  const headZ = OWNER_BED_SLEEP_POSE.z - 1.52;
  assert.ok(Math.abs(headZ - (BED_Z - 0.74)) < 0.1, 'kepala di bantal');
});

test('tidur di kasur: berjalan di lantai ke ujung kaki kasur tanpa menembus kasur', () => {
  const pose = newPose();
  // Mulai di samping kanan kasur: rute harus memutar lewat ujung kaki dulu.
  const startX = BED_X + 2.2;
  const startZ = BED_Z + 0.4;
  let moved = false;
  for (let i = 0; i < 30; i++) {
    writeSleepCutscenePose(pose, (SLEEP_WALK_SEC * i) / 30, startX, 0, startZ, Math.PI / 2);
    assert.equal(pose.y, 0, 'fase jalan tetap menapak lantai');
    assert.equal(pose.lieAngle, 0);
    assert.equal(pose.sitBlend, 0);
    assert.equal(pose.lieBlend, 0);
    assert.equal(pose.walking, true);
    const insideBedX = Math.abs(pose.x - BED_X) < 0.6;
    const insideBedZ = Math.abs(pose.z - BED_Z) < 1.0;
    assert.equal(insideBedX && insideBedZ, false, 'badan tidak berjalan menembus kasur');
    if (Math.hypot(pose.x - startX, pose.z - startZ) > 0.2) moved = true;
  }
  // Tepat di akhir fase jalan, badan sudah berdiri di depan ujung kaki kasur.
  writeSleepCutscenePose(pose, SLEEP_WALK_SEC, startX, 0, startZ, Math.PI / 2);
  assert.equal(pose.walking, false);
  assert.equal(moved, true, 'benar-benar berjalan mendekat');
  assert.ok(near(pose.x, BED_X));
  assert.ok(pose.z > BED_Z + 1.0, 'berhenti di depan ujung kaki kasur');
});

test('tidur di kasur: berputar, duduk di tepi kasur, lalu rebah tanpa melompat', () => {
  const pose = newPose();
  const startX = OWNER_ROOM_ORIGIN_X + 1.4;
  const startZ = OWNER_ROOM_ORIGIN_Z + 1.2;

  // Fase berputar: masih di lantai, yaw menuju 0 (membelakangi kasur).
  writeSleepCutscenePose(pose, SLEEP_WALK_SEC + SLEEP_TURN_SEC, startX, 0, startZ, Math.PI);
  assert.equal(pose.y, 0);
  assert.equal(pose.lieAngle, 0);
  assert.equal(pose.walking, false);
  assert.ok(near(pose.yaw, 0, 1e-6), 'menghadap ujung kaki kasur');
  assert.ok(near(pose.sitBlend, 0));

  // Fase duduk: pinggul turun ke tepi kasur, belum rebah.
  writeSleepCutscenePose(pose, SLEEP_WALK_SEC + SLEEP_TURN_SEC + SLEEP_SIT_SEC * 0.5, startX, 0, startZ, Math.PI);
  assert.ok(pose.y > 0 && pose.y < 0.5);
  assert.ok(pose.sitBlend > 0.2 && pose.sitBlend < 0.8);
  assert.equal(pose.lieBlend, 0);
  assert.equal(pose.lieAngle, 0);
  writeSleepCutscenePose(pose, SIT_END, startX, 0, startZ, Math.PI);
  assert.ok(near(pose.sitBlend, 1));
  assert.ok(near(pose.lieBlend, 0));
  assert.ok(pose.y > 0.2 && pose.y < 0.4, 'pinggul di ketinggian tepi kasur');
  assert.ok(pose.z > OWNER_BED_SLEEP_POSE.z, 'masih di tepi ujung kaki kasur');

  // Fase rebah: berporos di pinggul, tidak pernah melompat melebihi tinggi kasur.
  let maxY = -Infinity;
  for (let i = 0; i <= 60; i++) {
    writeSleepCutscenePose(pose, SIT_END + (SLEEP_RECLINE_SEC * i) / 60, startX, 0, startZ, Math.PI);
    if (pose.y > maxY) maxY = pose.y;
    assert.ok(pose.y <= OWNER_BED_SLEEP_POSE.y + 1e-6, 'tidak ada lompatan/terbang ke atas kasur');
    assert.ok(pose.lieAngle <= 1e-9 && pose.lieAngle >= OWNER_BED_SLEEP_POSE.lieAngle - 1e-9);
    assert.ok(near(pose.sitBlend + pose.lieBlend, 1), 'transisi duduk → telentang mulus');
    assert.ok(near(pose.yaw, 0));
    if (Math.abs(pose.x - BED_X) < 0.58 && Math.abs(pose.z - BED_Z) < 0.98) {
      assert.ok(pose.y >= 0.64, 'badan tidak menembus permukaan kasur saat masuk area kasur');
    }
  }
  assert.ok(maxY <= OWNER_BED_SLEEP_POSE.y + 1e-6);
  assert.ok(near(pose.x, OWNER_BED_SLEEP_POSE.x));
  assert.ok(near(pose.z, OWNER_BED_SLEEP_POSE.z));
  assert.ok(near(pose.y, OWNER_BED_SLEEP_POSE.y));
  assert.equal(pose.lieAngle, OWNER_BED_SLEEP_POSE.lieAngle);
  assert.ok(near(pose.lieBlend, 1));
  assert.ok(near(pose.sitBlend, 0));
  assert.equal(pose.done, false, 'belum selesai tepat setelah rebah');
});

test('tidur di kasur: napas pelan saat berbaring & selesai tepat di SLEEP_TOTAL_SEC', () => {
  const pose = newPose();
  // Napas saat berbaring: badan naik-turun halus mengikuti siklus napas.
  writeSleepCutscenePose(
    pose,
    SLEEP_CLIMB_SEC + SLEEP_BREATH_PERIOD_SEC / 4,
    OWNER_ROOM_ORIGIN_X + 1.4,
    0,
    OWNER_ROOM_ORIGIN_Z + 1.2,
    Math.PI
  );
  assert.ok(pose.breath > 0.99, 'menarik napas');
  assert.ok(near(pose.y, OWNER_BED_SLEEP_POSE.y + SLEEP_BREATH_RISE));
  writeSleepCutscenePose(
    pose,
    SLEEP_CLIMB_SEC + (SLEEP_BREATH_PERIOD_SEC * 3) / 4,
    OWNER_ROOM_ORIGIN_X + 1.4,
    0,
    OWNER_ROOM_ORIGIN_Z + 1.2,
    Math.PI
  );
  assert.ok(pose.breath < -0.99, 'menghembuskan napas');
  assert.ok(near(pose.y, OWNER_BED_SLEEP_POSE.y - SLEEP_BREATH_RISE));

  writeSleepCutscenePose(
    pose,
    SLEEP_TOTAL_SEC - 0.01,
    OWNER_ROOM_ORIGIN_X + 1.4,
    0,
    OWNER_ROOM_ORIGIN_Z + 1.2,
    Math.PI
  );
  assert.equal(pose.done, false);
  assert.ok(pose.progress < 1);

  writeSleepCutscenePose(
    pose,
    SLEEP_TOTAL_SEC + 3,
    OWNER_ROOM_ORIGIN_X + 1.4,
    0,
    OWNER_ROOM_ORIGIN_Z + 1.2,
    Math.PI
  );
  assert.equal(pose.done, true);
  assert.equal(pose.progress, 1);
  assert.ok(near(pose.x, OWNER_BED_SLEEP_POSE.x));
  assert.ok(near(pose.z, OWNER_BED_SLEEP_POSE.z));
  assert.ok(Math.abs(pose.y - OWNER_BED_SLEEP_POSE.y) <= SLEEP_BREATH_RISE + 1e-6);
  assert.equal(pose.lieAngle, OWNER_BED_SLEEP_POSE.lieAngle);
});

test('tidur di kasur: pinggul bergeser bertahap sebelum badan telentang', () => {
  const pose = newPose();
  let lastHip = BED_Z + 1;
  const frames = Math.round(SLEEP_RECLINE_SEC * 60);
  for (let i = 0; i <= frames; i++) {
    writeSleepCutscenePose(pose, SIT_END + i / frames * SLEEP_RECLINE_SEC, BED_X, 0, BED_Z + 2, 0);
    const hip = pose.z + (0.9 - 0.41 * pose.sitBlend) * Math.sin(pose.lieAngle);
    assert.ok(hip <= lastHip + 1e-6 && lastHip - hip < 0.04, 'geser satu arah, di bawah 4 cm per frame');
    if (i === Math.floor(frames / 2)) assert.ok(hip < BED_Z + 0.98);
    lastHip = hip;
  }
});
