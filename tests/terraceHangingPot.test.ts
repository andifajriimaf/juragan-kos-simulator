import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { YARD_DECOR_CATALOG } from '../src/data/data.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { renderRenovasiApp } from '../src/ui/phone/shopTab.ts';
import {
  buildTerraceHangingPot,
  computeHangingPotLeafSway,
  computeHangingPotSwingX,
  computeHangingPotSwingZ,
  updateTerraceHangingPot,
  HANGING_POT_LEAF_COUNT,
  HANGING_POT_LEAF_SWAY_AMP,
  HANGING_POT_LEAVES_PER_VINE,
  HANGING_POT_PIVOT_Y,
  HANGING_POT_ROPE_LENGTH,
  HANGING_POT_SWING_AMP_X,
  HANGING_POT_SWING_AMP_Z,
  HANGING_POT_VINE_COUNT,
  HANGING_POT_X,
  HANGING_POT_Z,
} from '../src/world/terraceHangingPot.ts';

function yardDecorButtonHtml(html: string): string {
  const start = html.indexOf('<button data-yard-decor="pot_gantung"');
  assert.ok(start >= 0, 'tombol pot gantung ada di kartu Toko');
  const end = html.indexOf('</button>', start);
  assert.ok(end >= 0, 'tombol pot gantung tertutup rapi');
  return html.slice(start, end + '</button>'.length);
}

test('pot gantung dijual di Toko setelah Blok B Lantai 2 dibangun', () => {
  const item = YARD_DECOR_CATALOG.find((d) => d.id === 'pot_gantung');
  assert.ok(item, 'pot gantung ada di katalog dekor Toko');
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
  const lockedBtn = yardDecorButtonHtml(lockedHtml);
  assert.match(lockedHtml, /Syarat: Bangun Lantai 2 Blok B/);
  assert.match(lockedBtn, /^<button data-yard-decor="pot_gantung"/);
  assert.match(lockedBtn, /disabled/);
  assert.match(lockedBtn, /Terkunci/);
  assert.doesNotMatch(lockedBtn, /Rp 55\.000/);

  st.upgrades.blok_b_lantai_2 = true;
  const unlockedHtml = renderRenovasiApp(st, view);
  const unlockedBtn = yardDecorButtonHtml(unlockedHtml);
  assert.doesNotMatch(unlockedHtml, /Syarat: Bangun Lantai 2 Blok B/);
  assert.match(unlockedBtn, /^<button data-yard-decor="pot_gantung"[^>]*class="[^"]*buy/);
  assert.doesNotMatch(unlockedBtn, /disabled/);
  assert.match(unlockedBtn, /Rp 55\.000/);

  st.yardDecor = { pot_gantung: true };
  const ownedBtn = yardDecorButtonHtml(renderRenovasiApp(st, view));
  assert.match(ownedBtn, /Terpasang/);
  assert.match(ownedBtn, /disabled/);
});

test('pot gantung bergoyang pelan & baru tampil di balok teras setelah dibeli', () => {
  assert.ok(Math.abs(computeHangingPotSwingZ(0)) < 1e-9);
  for (let t = 0; t < 30; t += 0.6) {
    assert.ok(Math.abs(computeHangingPotSwingZ(t)) <= HANGING_POT_SWING_AMP_Z + 1e-9);
    assert.ok(Math.abs(computeHangingPotSwingX(t)) <= HANGING_POT_SWING_AMP_X + 1e-9);
    for (let v = 0; v < HANGING_POT_VINE_COUNT; v++) {
      assert.ok(Math.abs(computeHangingPotLeafSway(t, v)) <= HANGING_POT_LEAF_SWAY_AMP + 1e-9);
    }
  }
  assert.notEqual(computeHangingPotSwingZ(1), computeHangingPotSwingZ(2));
  assert.notEqual(computeHangingPotSwingX(1), computeHangingPotSwingX(2));
  assert.notEqual(computeHangingPotLeafSway(1.3, 0), computeHangingPotLeafSway(1.3, 1));

  const scene = new THREE.Group();
  const refs = buildTerraceHangingPot(scene);
  assert.equal(refs.group.parent, scene);
  assert.equal(refs.group.name, 'kos-terrace-hanging-pot');
  assert.equal(refs.group.position.x, HANGING_POT_X);
  assert.equal(refs.group.position.y, HANGING_POT_PIVOT_Y);
  assert.equal(refs.group.position.z, HANGING_POT_Z);
  assert.equal(refs.group.visible, false, 'tersembunyi sebelum dibeli');
  assert.equal(refs.vines.length, HANGING_POT_VINE_COUNT);
  assert.equal(
    refs.leaves.reduce((total, batch) => total + batch.count, 0),
    HANGING_POT_LEAF_COUNT + HANGING_POT_VINE_COUNT * HANGING_POT_LEAVES_PER_VINE
  );
  assert.equal(refs.leaves.length, 1 + HANGING_POT_VINE_COUNT);
  const pose = new THREE.Matrix4();
  for (const [i, leaf] of refs.leaves.entries()) {
    assert.equal(leaf.parent, i === 0 ? refs.group : refs.vines[i - 1]);
    assert.equal(leaf.material, refs.leafMat, 'semua daun berbagi satu material');
    assert.equal(leaf.geometry, refs.leafGeo, 'semua daun berbagi satu geometri');
    for (let j = 0; j < leaf.count; j++) {
      leaf.getMatrixAt(j, pose);
      assert.ok(pose.elements[13] < 0, 'daun di bawah pivot masing-masing');
      assert.ok(pose.determinant() > 0);
    }
  }
  const potBody = refs.group.getObjectByName('terrace-hanging-pot-body');
  assert.ok(potBody instanceof THREE.Mesh, 'badan pot ada');
  assert.equal(potBody.material, refs.potMat, 'badan pot memakai material pot bersama');
  assert.ok(potBody.position.y < -HANGING_POT_ROPE_LENGTH, 'pot menggantung di bawah tali');

  // Belum dimiliki: tetap tersembunyi & tidak bergoyang.
  updateTerraceHangingPot(refs, 1.5, false);
  assert.equal(refs.group.visible, false);
  assert.equal(refs.group.rotation.z, 0);
  assert.equal(refs.group.rotation.x, 0);

  // Sudah dimiliki: muncul & bergoyang pelan sesuai elapsed.
  updateTerraceHangingPot(refs, 1.5, true);
  assert.equal(refs.group.visible, true);
  assert.ok(Math.abs(refs.group.rotation.z - computeHangingPotSwingZ(1.5)) < 1e-9);
  assert.ok(Math.abs(refs.group.rotation.x - computeHangingPotSwingX(1.5)) < 1e-9);
  for (let v = 0; v < refs.vines.length; v++) {
    assert.ok(Math.abs(refs.vines[v].rotation.x - computeHangingPotLeafSway(1.5, v)) < 1e-9);
  }

  // Aman tanpa refs.
  updateTerraceHangingPot(null, 1.5, true);
});
