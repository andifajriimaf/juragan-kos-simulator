import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3, Mesh } from 'three';
import { roomModel } from '../src/world/ownerRoomModel.ts';
import { ROOM_MENUS, ROOM_ICONS, OWNER_FURNITURE_CATALOG, isRoomSku, shopSection } from '../src/game/core/ownerFurniture.ts';

test('model per ruangan cocok dengan collider dan cukup satu draw call', () => {
  for (const key of Object.keys(ROOM_ICONS)) {
    assert.ok(isRoomSku(key));
    assert.ok(ROOM_MENUS[shopSection(key)].includes(key));
    const spec = OWNER_FURNITURE_CATALOG[key];
    const model = roomModel(key);
    const bounds = new Box3().setFromObject(model);
    const size = bounds.getSize(new Vector3());
    assert.ok(Math.abs(bounds.min.y) < .001, key);
    assert.ok(size.distanceTo(new Vector3(spec.width,spec.height,spec.depth)) < .001, key);
    assert.equal(model.children.length,1);
    const mesh = model.children[0];
    assert.ok(mesh instanceof Mesh && !Array.isArray(mesh.material));
    assert.ok(mesh.geometry.attributes.position.count / 3 <= 1500, key);
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});
