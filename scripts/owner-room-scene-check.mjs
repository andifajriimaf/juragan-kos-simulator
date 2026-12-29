// Run: node scripts/owner-room-scene-check.mjs
// Canvas stubs are for texture creation only; this test does not render pixels.
import { createServer } from 'vite';
import { Box3, Vector3, Scene, Group } from 'three';
import assert from 'node:assert/strict';
import { resolvePlayerCollisions } from '../src/controls/collision.ts';

const PLAYER_RADIUS = 0.3; // PlayerControls.playerRadius
const state = { upgrades: {}, rooms: [] };
const nop = () => {};
globalThis.document = {
  createElement(type) {
    if (type !== 'canvas') throw new Error(type);
    const canvas = { width: 0, height: 0 };
    const ctx = new Proxy({
      canvas,
      createLinearGradient: () => ({ addColorStop: nop }),
      createRadialGradient: () => ({ addColorStop: nop }),
      measureText: () => ({ width: 10 }),
    }, { get(t, p) { return p in t ? t[p] : nop; } });
    canvas.getContext = () => ctx;
    return canvas;
  },
};
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
});
try {
  const { OwnerRoomScene } = await vite.ssrLoadModule('/src/world/ownerRoomScene.ts');
  const { syncOwnerHouseFacade, OWNER_HOME_FACADE_NAME } = await vite.ssrLoadModule('/src/world/ownerHouseFacade.ts');
  const { disposeObject3D } = await vite.ssrLoadModule('/src/world/disposeObject.ts');
  const {
    getOwnerRoomWalkBounds, OWNER_ROOM_ORIGIN_X, OWNER_ROOM_ORIGIN_Z,
    OWNER_ROOM_ENTRY, OWNER_ROOM_WAKE_SPOT,
  } = await vite.ssrLoadModule('/src/game/core/ownerRoom.ts');
  let previousWidth = 0;
  let baseMeshes = 0;
  const scene = new Scene();
  const { buildOwnerHomeEntrance } = await vite.ssrLoadModule('/src/world/ownerRoomDoor.ts');
  const entries = [];
  const gate = buildOwnerHomeEntrance(scene, entries);
  assert.equal(entries[0], gate);
  assert.equal(gate.children.length, 2);
  assert.equal(gate.getObjectByName('ownerHomePlaque').userData.interactable.id, 'owner_room_entry_door');
  scene.remove(gate);
  disposeObject3D(gate);
  const facade = new Group();
  facade.name = OWNER_HOME_FACADE_NAME;
  scene.add(facade);
  for (let tier = 1; tier <= 4; tier++) {
    const progress = { house: tier, bed: tier, desk: tier, storage: tier, lounge: tier };
    const room = new OwnerRoomScene(progress);
    room.group.visible = true; // As when entering the room.
    room.group.updateMatrixWorld(true);
    const size = new Box3().setFromObject(room.group).getSize(new Vector3());
    const bounds = getOwnerRoomWalkBounds(tier);
    let meshes = 0;
    // Batched furniture keeps hidden originals for the decor editor.
    room.group.traverseVisible((obj) => { if (obj.isMesh) meshes++; });
    assert.ok(meshes > 0, 'room visible');
    if (tier === 1) baseMeshes = meshes;
    assert.ok(meshes <= baseMeshes + 100, 'annex mesh budget');
    assert.ok(size.x > previousWidth);
    assert.equal(room.getInteractables().length, 4);
    assert.equal(new Set(room.getInteractables()).size, 4);
    assert.ok(room.colliders.every((c) => c.minX < c.maxX && c.minZ < c.maxZ));
    // Same circle and indoor collision rules as applyPlayerMovement.
    const collides = (x, z) => resolvePlayerCollisions(
      { x, y: OWNER_ROOM_ENTRY.y, z }, PLAYER_RADIUS, room.colliders, state, false);
    assert.ok(!collides(OWNER_ROOM_ENTRY.x, OWNER_ROOM_ENTRY.z));
    assert.ok(!collides(OWNER_ROOM_WAKE_SPOT.x, OWNER_ROOM_WAKE_SPOT.z));
    if (tier > 1) {
      const z = OWNER_ROOM_ORIGIN_Z + 0.25;
      for (let x = OWNER_ROOM_ORIGIN_X + 3.7; x < bounds.maxX - 0.6; x += 0.1) {
        assert.ok(!collides(x, z), `Lv${tier} annex corridor at ${x.toFixed(2)}`);
      }
      assert.ok(collides(bounds.maxX, z), `Lv${tier} wardrobe remains solid`);
    }
    assert.equal(room.toggleLamp(), false);
    assert.equal(room.toggleLamp(), true);
    syncOwnerHouseFacade(scene, tier);
    assert.equal(facade.children.length, tier === 1 ? 0 : 1);
    const current = facade.children[0];
    let facadeMeshes = 0;
    current?.traverseVisible(obj => { if (obj.isMesh) facadeMeshes++; });
    if (tier > 1) assert.ok(facadeMeshes > 0 && facadeMeshes <= 6, 'batched facade');
    syncOwnerHouseFacade(scene, tier);
    assert.equal(facade.children[0], current, 'unchanged facade reused');
    console.log('Lv' + tier + ': ' + meshes + ' meshes, ' + room.colliders.length + ' colliders, width ' + size.x.toFixed(2) + 'm');
    previousWidth = size.x;
    disposeObject3D(room.group);
  }
  syncOwnerHouseFacade(scene, 1);
  assert.equal(facade.children.length, 0);
  console.log('Owner room geometry, traversable annex, facade reset and disposal: PASS');
} finally {
  await vite.close();
  delete globalThis.document;
}
