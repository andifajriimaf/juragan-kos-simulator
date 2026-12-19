import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { GameState } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { computeTerraceNotice } from '../src/game/core/terraceNotice.ts';
import { buildTerraceNoticeBoard, updateTerraceNoticeBoard } from '../src/world/terraceNoticeBoard.ts';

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

test('papan memilih satu pengingat terpenting: tagihan, keluhan, event musim, lalu kalem', () => {
  const st = createInitialState();
  assert.equal(computeTerraceNotice(st).kind, 'calm');
  assert.equal(computeTerraceNotice(st).app, 'home');

  // Event musim aktif terpilih saat tidak ada tagihan/keluhan.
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
});

test('kunci isi papan hanya berubah saat data pengingat berubah', () => {
  const st = createInitialState();
  const calmA = computeTerraceNotice(st);
  const calmB = computeTerraceNotice(st);
  assert.equal(calmA.key, calmB.key);

  setTenant(st, 0, 'due', true);
  const dueOne = computeTerraceNotice(st);
  assert.notEqual(dueOne.key, calmA.key);
  assert.equal(dueOne.key, computeTerraceNotice(st).key);

  setTenant(st, 1, 'due', true);
  const dueTwo = computeTerraceNotice(st);
  assert.notEqual(dueTwo.key, dueOne.key);

  // Event Lebaran yang THR-nya sudah dibagi tidak lagi jadi pengingat.
  const lebaran = createInitialState();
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
