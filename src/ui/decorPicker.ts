import type * as THREE from 'three';
import { furnitureLabel, type PieceId } from '../game/core/ownerDecor.ts';
import { isOwnedId, OWNER_FURNITURE_CATALOG } from '../game/core/ownerFurniture.ts';
import type { Furniture } from '../world/ownerLayout';
import type { OwnerRoomScene } from '../world/ownerRoomScene';
import type { createDecorCatalog } from './ownerDecorCatalog';

export function createDecorPicker(room: OwnerRoomScene, furnitureCatalog: ReturnType<typeof createDecorCatalog>) {
  const { layout } = room;
  const roots: THREE.Object3D[] = [];
  const owners = new Map<THREE.Object3D, Furniture>();
  function refreshItems() {
    roots.length = 0;
    owners.clear();
    for (const p of layout.items) {
      roots.push(p.root);
      p.root.traverse(obj => owners.set(obj, p));
    }
    const progress = room.progress;
    const tiers: Partial<Record<PieceId, number>> = {
      bed: progress.bed, nightstand: progress.bed, desk: progress.desk, chair: progress.desk,
      wardrobe: progress.storage, cabinet: progress.storage, bookshelf: progress.storage,
      sofa: progress.lounge, coffee: progress.lounge,
    };
    furnitureCatalog.render(layout.items.map(p => ({
      id: p.id,
      label: furnitureLabel(p) + (isOwnedId(p.id) ? ' #' + p.id.slice(6) : ''),
      thumbnail: p.sku ? 'sku/' + p.sku : 'room/' + p.id + (tiers[p.id] ? '/' + tiers[p.id] : ''),
    })), layout.warehouse.map(p => ({
      id: p.id, label: OWNER_FURNITURE_CATALOG[p.sku].name + ' #' + p.id.slice(6),
      thumbnail: 'sku/' + p.sku,
    })));
  }
  return {
    refreshItems,
    pick(ray: THREE.Raycaster) {
      const hit = ray.intersectObjects(roots, true).find(({ object }) => {
        for (let node: THREE.Object3D | null = object; node; node = node.parent) {
          if (!node.visible) return false;
        }
        return true;
      });
      return hit && owners.get(hit.object);
    },
  };
}
