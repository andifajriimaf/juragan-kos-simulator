import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { GameState } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { computeTerraceNotice } from '../src/game/core/terraceNotice.ts';
import { buildTerraceNoticeBoard, updateTerraceNoticeBoard } from '../src/world/terraceNoticeBoard.ts';
import { performNoticeBoardInteraction } from '../src/ui/interactions/terraceNotice.ts';

function finishAllTasks(st: GameState, except: Partial<NonNullable<GameState['dailyChores']>> = {}): void {
  st.dailyChores = {
    day: st.day,
    sweptMorning: true,
    wateredAfternoon: true,
    coffeeSoldCount: 1,
    codDelivered: true,
    coffeeTenantIds: [],
    galonRefilled: false,
    ...except,
  };
}

function setTenant(
  st: GameState,
  idx: number,
  rentStatus: 'paid' | 'due' | 'late',
  complaintResolved?: boolean
): void {
  st.rooms[idx].tenant = {
    name: `Penghuni ${idx + 1}`,
    rentStatus,
    complaint: complaintResolved === undefined
      ? undefined
      : { id: `c${idx}`, kind: 'lampu', message: 'Lampu mati', rewardMoney: 0, resolved: complaintResolved },
  } as unknown as NonNullable<GameState['rooms'][number]['tenant']>;
}

test('papan memilih satu pengingat terpenting: tagihan, keluhan, event musim, sisa tugas, lalu kalem', () => {
  const st = createInitialState();
  const tasks = computeTerraceNotice(st);
  assert.equal(tasks.kind, 'tasks');
  assert.equal(tasks.title, '3 Tugas Harian Tersisa');
  assert.equal(tasks.app, 'tugas');
  assert.equal(tasks.key, 'tasks:3');

  // Sisa tugas harian mengikuti progres dailyChores hari ini.
  finishAllTasks(st, { sweptMorning: false, codDelivered: false });
  const twoLeft = computeTerraceNotice(st);
  assert.equal(twoLeft.kind, 'tasks');
  assert.equal(twoLeft.title, '2 Tugas Harian Tersisa');
  assert.equal(twoLeft.app, 'tugas');
  assert.equal(twoLeft.key, 'tasks:2');
  assert.notEqual(twoLeft.key, tasks.key);

  // Event musim aktif lebih penting daripada sisa tugas harian.
  st.activeSeasonEvent = {
    kind: 'musim_maba',
    label: 'Musim Mahasiswa Baru',
    desc: 'Banyak maba cari kos!',
    dayStarted: 4,
  };
  const season = computeTerraceNotice(st);
  assert.equal(season.kind, 'season');
  assert.equal(season.title, 'Musim Mahasiswa Baru');
  assert.equal(season.app, 'rival');

  // Keluhan aktif lebih penting daripada event musim.
  setTenant(st, 0, 'paid', false);
  const complaint = computeTerraceNotice(st);
  assert.equal(complaint.kind, 'complaint');
  assert.match(complaint.detail, /1 keluhan/);
  assert.equal(complaint.app, 'wa');

  // Tagihan jatuh tempo lebih penting daripada segalanya (due + late dihitung).
  setTenant(st, 1, 'due', true);
  setTenant(st, 2, 'late', true);
  const due = computeTerraceNotice(st);
  assert.equal(due.kind, 'due');
  assert.match(due.detail, /2 kamar/);
  assert.equal(due.app, 'billing');

  // Semua tugas tuntas & tidak ada pengingat lain -> semua aman.
  const done = createInitialState();
  finishAllTasks(done);
  const calm = computeTerraceNotice(done);
  assert.equal(calm.kind, 'calm');
  assert.equal(calm.app, 'home');
});

test('kunci isi papan hanya berubah saat data pengingat berubah', () => {
  const st = createInitialState();
  const tasksA = computeTerraceNotice(st);
  const tasksB = computeTerraceNotice(st);
  assert.equal(tasksA.key, 'tasks:3');
  assert.equal(tasksA.key, tasksB.key);

  // Jumlah sisa tugas berubah -> kunci berubah; jumlah sama -> kunci tetap.
  finishAllTasks(st, { sweptMorning: false, codDelivered: false });
  const tasksTwo = computeTerraceNotice(st);
  assert.equal(tasksTwo.key, 'tasks:2');
  assert.notEqual(tasksTwo.key, tasksA.key);
  const sameCountOtherSet = createInitialState();
  finishAllTasks(sameCountOtherSet, { wateredAfternoon: false, codDelivered: false });
  assert.equal(computeTerraceNotice(sameCountOtherSet).key, 'tasks:2');

  setTenant(st, 0, 'due', true);
  const dueOne = computeTerraceNotice(st);
  assert.notEqual(dueOne.key, tasksTwo.key);
  assert.equal(dueOne.key, computeTerraceNotice(st).key);

  setTenant(st, 1, 'due', true);
  const dueTwo = computeTerraceNotice(st);
  assert.notEqual(dueTwo.key, dueOne.key);

  // Event Lebaran yang THR-nya sudah dibagi tidak lagi jadi pengingat.
  const lebaran = createInitialState();
  finishAllTasks(lebaran);
  lebaran.activeSeasonEvent = {
    kind: 'lebaran',
    label: 'Pekan Lebaran & Mudik',
    desc: 'Bagi THR staf',
    dayStarted: 28,
    thrPaid: true,
  };
  assert.equal(computeTerraceNotice(lebaran).kind, 'calm');
  lebaran.activeSeasonEvent = { ...lebaran.activeSeasonEvent, thrPaid: false };
  assert.equal(computeTerraceNotice(lebaran).kind, 'season');
});

test('papan pengumuman dipasang sekali di dinding teras & bisa diketuk', () => {
  const scene = new THREE.Scene();
  const interactables: THREE.Object3D[] = [];
  const refs = buildTerraceNoticeBoard(scene, interactables);

  assert.equal(refs.group.parent, scene);
  assert.equal(refs.group.name, 'kos-terrace-notice-board');
  const pos = refs.group.position;
  assert.ok(Math.abs(pos.x - 2.5) < 0.001);
  assert.ok(Math.abs(pos.y - 1.9) < 0.001);
  assert.ok(pos.z > -3.39 && pos.z < -3.3, `papan menempel di dinding teras (z=${pos.z})`);
  assert.equal(interactables.length, 1);
  assert.equal(interactables[0], refs.group);
  const info = refs.group.userData.interactable as { kind: string; id: string } | undefined;
  assert.equal(info?.kind, 'notice_board');
  assert.equal(info?.id, 'terrace_notice_board');
  assert.equal(refs.lastKey, '');

  const notice = computeTerraceNotice(createInitialState());
  updateTerraceNoticeBoard(null, notice);
  updateTerraceNoticeBoard(refs, null);
  updateTerraceNoticeBoard(refs, notice);
  assert.equal(refs.lastKey, notice.key);

  // Kunci sama -> tidak menggambar ulang; kunci baru -> kunci terakhir ikut berubah.
  refs.lastKey = notice.key;
  updateTerraceNoticeBoard(refs, notice);
  assert.equal(refs.lastKey, notice.key);
  updateTerraceNoticeBoard(refs, {
    kind: 'due',
    title: 'Tagihan Jatuh Tempo',
    detail: '2 kamar belum bayar sewa',
    app: 'billing',
    key: 'due:2',
  });
  assert.equal(refs.lastKey, 'due:2');
});

test('ketuk papan membuka HP di aplikasi Tugas saat ada sisa tugas harian', () => {
  const st = createInitialState();
  finishAllTasks(st, { sweptMorning: false, codDelivered: false });
  const opened: string[] = [];
  performNoticeBoardInteraction({
    currentState: () => st,
    openPhone: (tab) => opened.push(tab),
  });
  assert.deepEqual(opened, ['tugas']);

  // Tagihan jatuh tempo tetap lebih dulu membuka Tagihan.
  setTenant(st, 0, 'due', true);
  performNoticeBoardInteraction({
    currentState: () => st,
    openPhone: (tab) => opened.push(tab),
  });
  assert.deepEqual(opened, ['tugas', 'billing']);

  // Semua tugas tuntas -> kembali ke Beranda.
  const done = createInitialState();
  finishAllTasks(done);
  performNoticeBoardInteraction({
    currentState: () => done,
    openPhone: (tab) => opened.push(tab),
  });
  assert.deepEqual(opened, ['tugas', 'billing', 'home']);
});
