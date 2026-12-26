import type { Object3D, Sprite } from 'three';
import type { AnimatedFbxCharacter } from './characters/types';

interface TenantVisualSlot {
  tenantRig: AnimatedFbxCharacter | null;
  tenantBadge: Sprite | null;
  tenantRoam?: unknown;
}

const RETRY_DELAY_MS = 2000;
const pending = new WeakMap<object, object>();
const retry = new WeakMap<object, { id: string; at: number }>();

export function canRequestTenantVisual(slot: object, id: string, now: number): boolean {
  const failed = retry.get(slot);
  return !failed || failed.id !== id || now >= failed.at;
}

export function startTenantVisualRequest(slot: object): object {
  const token = {};
  pending.set(slot, token);
  retry.delete(slot);
  return token;
}

export function isTenantVisualRequestCurrent(slot: object, token: object): boolean {
  return pending.get(slot) === token;
}

export function failTenantVisualRequest(slot: object, token: object, id: string, now: number): boolean {
  if (!isTenantVisualRequestCurrent(slot, token)) return false;
  pending.delete(slot);
  retry.set(slot, { id, at: now + RETRY_DELAY_MS });
  return true;
}

export function clearTenantBadge(slot: TenantVisualSlot, dispose: (sprite: Sprite) => void): void {
  const badge = slot.tenantBadge;
  if (!badge) return;
  slot.tenantBadge = null;
  badge.removeFromParent();
  dispose(badge);
}

export function clearTenantVisualSlot(
  slot: TenantVisualSlot,
  removeInteractable: (obj: Object3D) => void,
  disposeBadge: (sprite: Sprite) => void
): void {
  pending.delete(slot);
  retry.delete(slot);
  clearTenantBadge(slot, disposeBadge);
  const rig = slot.tenantRig;
  if (rig) {
    removeInteractable(rig.group);
    rig.group.removeFromParent();
    // Only release per-instance animation bindings; GLB GPU buffers are shared.
    rig.dispose?.();
    slot.tenantRig = null;
  }
  slot.tenantRoam = undefined;
}

export function syncTenantBadgeSprite(
  slot: TenantVisualSlot,
  text: string | null,
  bg: string,
  sleeping: boolean,
  create: (text: string, bg: string) => Sprite,
  dispose: (sprite: Sprite) => void
): void {
  const group = slot.tenantRig?.group;
  if (!group || text === null) {
    clearTenantBadge(slot, dispose);
    return;
  }
  const key = text + '|' + bg + '|' + sleeping;
  if (slot.tenantBadge?.userData.tenantBadgeKey === key && slot.tenantBadge.parent === group) return;
  clearTenantBadge(slot, dispose);
  const badge = create(text, bg);
  badge.userData.tenantBadgeKey = key;
  badge.position.set(0, sleeping ? 0.65 : 2.25, sleeping ? 0.65 : 0);
  group.add(badge);
  slot.tenantBadge = badge;
}
