import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Sprite, SpriteMaterial } from 'three';
import type { AnimatedFbxCharacter } from '../src/world/characters/types.ts';
import {
  canRequestTenantVisual, startTenantVisualRequest, isTenantVisualRequestCurrent,
  failTenantVisualRequest, clearTenantVisualSlot, syncTenantBadgeSprite,
} from '../src/world/tenantVisualState.ts';

function fixture() {
  const group = new Group();
  const parent = new Group();
  parent.add(group);
  let disposed = 0;
  const rig = {
    group, dispose: () => { disposed++; },
  } as AnimatedFbxCharacter;
  const slot = { tenantRig: rig as AnimatedFbxCharacter | null, tenantBadge: null as Sprite | null, tenantRoam: { waypoints: [1] } as unknown };
  return { slot, group, parent, disposed: () => disposed };
}

test('a failed NPC load can retry after backoff, and a replacement identity need not wait', () => {
  const { slot } = fixture();
  const first = startTenantVisualRequest(slot);
  assert.equal(failTenantVisualRequest(slot, first, 'old', 100), true);
  assert.equal(isTenantVisualRequestCurrent(slot, first), false);
  assert.equal(canRequestTenantVisual(slot, 'old', 2099), false);
  assert.equal(canRequestTenantVisual(slot, 'old', 2100), true);
  assert.equal(canRequestTenantVisual(slot, 'new', 101), true);
  const second = startTenantVisualRequest(slot);
  assert.equal(failTenantVisualRequest(slot, first, 'old', 2200), false);
  assert.equal(isTenantVisualRequestCurrent(slot, second), true);
});

test('tenant replacement removes rig, badge, interactable, stale route and pending request', () => {
  const { slot, group, parent, disposed } = fixture();
  const token = startTenantVisualRequest(slot);
  const badge = new Sprite(new SpriteMaterial());
  slot.tenantBadge = badge;
  group.add(badge);
  let badgeDisposals = 0;
  let removed = 0;
  const cleanup = () => clearTenantVisualSlot(slot, obj => {
    assert.equal(obj, group); removed++;
  }, obj => {
    assert.equal(obj, badge); obj.material.dispose(); badgeDisposals++;
  });
  cleanup();
  cleanup();
  assert.equal(parent.children.length, 0);
  assert.equal(group.children.length, 0);
  assert.equal(slot.tenantRig, null);
  assert.equal(slot.tenantBadge, null);
  assert.equal(slot.tenantRoam, undefined);
  assert.equal(removed, 1);
  assert.equal(disposed(), 1);
  assert.equal(badgeDisposals, 1);
  const newToken = startTenantVisualRequest(slot);
  assert.equal(isTenantVisualRequestCurrent(slot, token), false);
  assert.equal(isTenantVisualRequestCurrent(slot, newToken), true);
});

test('pending NPC request is invalidated even when no rig has loaded yet', () => {
  const slot = { tenantRig: null, tenantBadge: null };
  const token = startTenantVisualRequest(slot);
  clearTenantVisualSlot(slot, () => assert.fail(), () => assert.fail());
  assert.equal(isTenantVisualRequestCurrent(slot, token), false);
});

test('100 repeated badge refreshes keep exactly one sprite and dispose replaced or removed sprites', () => {
  const { slot, group } = fixture();
  let created = 0;
  let disposed = 0;
  const create = () => { created++; return new Sprite(new SpriteMaterial()); };
  const dispose = (sprite: Sprite) => { sprite.material.dispose(); disposed++; };
  for (let i = 0; i < 100; i++) syncTenantBadgeSprite(slot, '!', '#dc2626', false, create, dispose);
  assert.equal(created, 1);
  assert.equal(group.children.length, 1);
  assert.equal(slot.tenantBadge?.position.y, 2.25);
  syncTenantBadgeSprite(slot, 'Zzz', '#4f46e5', true, create, dispose);
  assert.equal(group.children.length, 1);
  assert.equal(created, 2);
  assert.equal(disposed, 1);
  assert.equal(slot.tenantBadge?.position.y, 0.65);
  assert.equal(slot.tenantBadge?.position.z, 0.65);
  syncTenantBadgeSprite(slot, null, '', false, create, dispose);
  assert.equal(group.children.length, 0);
  assert.equal(disposed, 2);
  assert.equal(slot.tenantBadge, null);
});
