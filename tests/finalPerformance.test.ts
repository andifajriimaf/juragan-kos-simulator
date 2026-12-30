import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { AABB } from '../src/world/KosWorld.ts';
import { sealStaticColliderPrefix, nextColliderIndex } from '../src/world/staticColliderIndex.ts';
import { retainStaticColliderPrefix } from '../src/world/colliderFill.ts';
import { resolvePlayerCollisions } from '../src/controls/collision.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { updateRaycastTarget, type RaycastTargetHost } from '../src/ui/interactions/raycastTargetSystem.ts';
import { SAVE_BACKUP_KEYS, SAVE_KEY, backupCurrentSave } from '../src/game/save/saveBackup.ts';
import { addLakeBatch } from '../src/world/sideZone/lakeStaticDetails.ts';

const box = (x: number): AABB => ({ minX: x, maxX: x + 0.5, minZ: -1, maxZ: 1, floor: 1 });

test('sealed side-zone prefix allows moving, removed and appended suffix colliders', () => {
  const colliders = [box(0), box(30), box(60)];
  sealStaticColliderPrefix(colliders);
  const vehicle = box(4);
  colliders.push(vehicle, box(10));
  const state = createInitialState();
  for (const x of [0.1, 4.1, 10.1, 30.1, 60.1]) {
    const a = { x, y: 0, z: 0 }, b = { ...a };
    resolvePlayerCollisions(a, .25, colliders, state);
    resolvePlayerCollisions(b, .25, [...colliders], state);
    assert.deepEqual(a, b);
  }
  vehicle.minX = 16;
  vehicle.maxX = 17;
  colliders.splice(4, 1);
  colliders.push(box(25));
  assert.equal(nextColliderIndex(colliders, 16, 0, .25, 0), 3);
  for (const x of [4.1, 16.1, 25.1]) {
    const a = { x, y: 0, z: 0 }, b = { ...a };
    resolvePlayerCollisions(a, .25, colliders, state);
    resolvePlayerCollisions(b, .25, [...colliders], state);
    assert.deepEqual(a,b);
  }
});

test('combined static prefix is kept without per-frame slot writes, then rebuilt on append', () => {
  const source = [box(1), box(2)];
  let slotWrites = 0;
  const out = new Proxy<AABB[]>([], {
    set(target, prop, value) {
      if (prop !== 'length') slotWrites++;
      return Reflect.set(target, prop, value);
    },
  });
  retainStaticColliderPrefix(source, out);
  assert.equal(slotWrites, 2);
  out.push(box(5));
  slotWrites = 0;
  retainStaticColliderPrefix(source, out);
  assert.equal(slotWrites, 0);
  assert.deepEqual([...out], source);
  source.push(box(9));
  retainStaticColliderPrefix(source, out);
  assert.equal(slotWrites, 3);
  assert.deepEqual([...out], source);
  assert.equal(nextColliderIndex(out, 9.1, 0, .25, 0), 2);
});

test('locked weed outside normal pickup radius retains near reason, ignoring hidden and distant objects', () => {
  const state = createInitialState();
  const root = new THREE.Group();
  const hidden = new THREE.Group();
  hidden.visible = false;
  root.add(hidden);
  const makeWeed = (id: string, x: number, parent: THREE.Group) => {
    const object = new THREE.Object3D();
    object.position.x = x;
    object.userData.interactable = { kind: 'weed', id };
    parent.add(object);
    return object;
  };
  const weed = makeWeed('near', 1.3, root);
  const other = makeWeed('hidden', 0.5, hidden);
  const far = makeWeed('far', 100, root);
  root.updateMatrixWorld(true);
  const element = () => ({
    textContent: '',
    classList: { add() {}, remove() {}, toggle() {} },
  }) as unknown as HTMLElement;
  const targetInfo = element();
  const host: RaycastTargetHost = {
    state, started: true, modalOpen: false, cameraMode: 'isometric',
    camera: new THREE.PerspectiveCamera(), raycaster: new THREE.Raycaster(),
    playerPos: new THREE.Vector3(), interactables: [far, other, weed],
    rayNdc: new THREE.Vector2(), rayHits: [], rayWorldPos: new THREE.Vector3(),
    highlightPos: new THREE.Vector3(), currentTarget: null,
    elPrompt: element(), elPromptLabel: element(), elTouchInteract: element(),
    touchUi: true, elTargetInfo: targetInfo,
    setInteractHighlight() {},
    isInteractableSkipped: () => true,
    unavailableReason: info => info.id,
  };
  updateRaycastTarget(host);
  assert.equal(host.currentTarget, null);
  assert.equal(targetInfo.textContent, '⛔ near');
  weed.position.x = 2;
  root.updateMatrixWorld(true);
  updateRaycastTarget(host);
  assert.equal(targetInfo.textContent, '');

  // When available, the touch button carries the action and the HUD only adds context.
  weed.position.x = 0.6;
  root.updateMatrixWorld(true);
  const available = { ...host, isInteractableSkipped: () => false };
  weed.userData.interactable.label = 'Cabut rumput';
  updateRaycastTarget(available);
  assert.equal(available.elTouchInteract.textContent, 'Cabut rumput');
  assert.equal(targetInfo.textContent, '');
  weed.userData.interactable.label = 'Cabut rumput (Energi 2)';
  updateRaycastTarget(available);
  assert.equal(available.elTouchInteract.textContent, 'Cabut rumput');
  assert.equal(targetInfo.textContent, '🎯 (Energi 2)');
  weed.userData.interactable.label = 'Cabut rumput di belakang rumah';
  updateRaycastTarget(available);
  assert.match(available.elTouchInteract.textContent ?? '', /…$/);
  assert.equal(targetInfo.textContent, '🎯 Cabut rumput di belakang rumah');
});

test('automatic backup reads the full current envelope only once', () => {
  const values = new Map([[SAVE_KEY, '{"state":"old"}']]);
  let currentReads = 0;
  backupCurrentSave({
    getItem(key) {
      if (key === SAVE_KEY) currentReads++;
      return values.get(key) ?? null;
    },
    setItem(key, value) { values.set(key, value); },
    removeItem(key) { values.delete(key); },
  });
  assert.equal(currentReads, 1);
  assert.equal(values.get(SAVE_BACKUP_KEYS[0]), '{"state":"old"}');
});

test('frozen lake batch retains its instance positions and follows parent movement', () => {
  const root = new THREE.Group();
  const material = new THREE.MeshBasicMaterial();
  const geometry = new THREE.BoxGeometry();
  const batch = addLakeBatch(root, geometry, material, [[1,2,3]]);
  const local = new THREE.Matrix4();
  batch.getMatrixAt(0, local);
  assert.equal(batch.matrixAutoUpdate, false);
  assert.deepEqual(new THREE.Vector3().setFromMatrixPosition(local).toArray(), [1,2,3]);
  root.position.set(3,4,5);
  root.updateMatrixWorld(true);
  assert.deepEqual(new THREE.Vector3().setFromMatrixPosition(batch.matrixWorld).toArray(), [3,4,5]);
  geometry.dispose(); material.dispose(); batch.dispose();
});
