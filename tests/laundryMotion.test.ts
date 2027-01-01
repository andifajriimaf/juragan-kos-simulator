import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { bindDoors, stepDoors } from '../src/world/laundryMotion.ts';
import { deliveryBag, stepCustomer } from '../src/world/laundryHandover.ts';

test('Engsel bawah dan atas bergerak bergantian lalu kembali ke satu kabinet', () => {
  const g = new THREE.Group();
  const closed = new THREE.Mesh();
  g.add(closed);
  bindDoors(g, closed, new THREE.BoxGeometry(), new THREE.CircleGeometry(), 0.28);
  const [, shell, lower, upper] = g.children;
  stepDoors(g, 'idle', 0.1, true);
  assert.ok(closed.visible && !shell.visible);
  stepDoors(g, 'prep_wash', 0.56, true);
  assert.ok(!closed.visible && shell.visible && lower.rotation.y < -1 && !upper.rotation.y);
  stepDoors(g, 'washing', 1.3, true);
  assert.ok(closed.visible && !shell.visible);
  stepDoors(g, 'washed', 0.1, true);
  stepDoors(g, 'drying', 0.3, true);
  assert.ok(lower.rotation.y < 0 && !upper.rotation.y);
  stepDoors(g, 'drying', 0.55, true);
  assert.ok(!lower.rotation.y && upper.rotation.y < 0);
  stepDoors(g, 'done', 0.01, false);
  stepDoors(g, 'idle', 0.01, false);
  assert.ok(closed.visible && !shell.visible && !lower.visible && !upper.visible);
});

test('Pelanggan menyimpan HP saat berjalan atau saat membawa pakaian', () => {
  const e = { bag: deliveryBag(1), phase: 0, giving: 0, phone: false, waiting: false };
  let phone = false;
  const rig = { update() {}, setWalking() {}, setHoldingPhone(v: boolean) { phone = v; } };
  stepCustomer(e, rig, false, true, 0.1, 1);
  assert.ok(e.bag.visible && !phone);
  e.waiting = true;
  e.giving = 0.38;
  stepCustomer(e, rig, false, true, 0.4, 1);
  assert.ok(!e.bag.visible && !phone);
  stepCustomer(e, rig, false, true, 0.1, 1);
  assert.ok(phone);
  stepCustomer(e, rig, true, true, 0.1, 1);
  assert.ok(!phone);
});
