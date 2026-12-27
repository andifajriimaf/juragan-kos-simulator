import * as THREE from 'three';
import { accessError, halfDepth, halfWidth, placementError, readLayout, worldPoint,
  type Item, type Layout, type PieceId, type Placement } from '../game/core/ownerDecor.ts';
import { OWNER_ROOM_ANNEX_WIDTH, OWNER_ROOM_ORIGIN_X, OWNER_ROOM_ORIGIN_Z } from '../game/core/ownerRoom.ts';
import { batchDecor, batchOwnerHouseParts } from './ownerHouseBatch';
import type { AABB } from './KosWorld';

export interface Furniture extends Item {
  root: THREE.Group;
  initial: Placement;
  yaw: number;
  collider?: AABB;
}

const props: Partial<Record<PieceId, [number, number]>> = {
  chair: [0.46, 0.46], slippers: [0.29, 0.31], rug: [2.4, 1.55], bin: [0.24, 0.24],
  powerStrip: [0.5, 0.15], mat: [1.74, 1.25],
};

export class OwnerLayout {
  readonly items: Furniture[] = [];
  readonly colliders: AABB[] = [];
  saved?: Layout;

  private readonly staticRoot = new THREE.Group();
  private unbatch?: () => void;

  constructor(private readonly group: THREE.Group, readonly house: number) {
    group.add(this.staticRoot);
  }

  setEditing(editing: boolean) {
    if (editing) {
      this.unbatch?.();
      this.unbatch = undefined;
    } else if (!this.unbatch) {
      this.unbatch = batchDecor(this.staticRoot);
    }
  }

  readonly add = (id: PieceId, root: THREE.Group, x: number, z: number, yaw: number,
    footprint?: readonly [number, number]) => {
    const size = footprint ?? props[id];
    if (!size) throw new Error('Ukuran perabot belum diatur: ' + id);
    const collider = footprint ? { minX: 0, maxX: 0, minZ: 0, maxZ: 0 } : undefined;
    if (collider) this.colliders.push(collider);
    root.name = id;
    batchOwnerHouseParts(root);
    const interactive = id === 'bed' || id === 'desk';
    (interactive ? this.group : this.staticRoot).add(root);
    const initial = { x, z, turn: 0 };
    const item = { id, root, initial, yaw, ...initial, width: size[0], depth: size[1],
      solid: !!collider, collider };
    this.items.push(item);
    this.move(item, initial);
  };

  move(item: Furniture, p: Placement) {
    item.x = p.x;
    item.z = p.z;
    item.turn = p.turn;
    item.root.position.set(p.x, 0, p.z);
    item.root.rotation.y = item.yaw + p.turn * Math.PI / 2;
    if (item.collider) {
      const x = OWNER_ROOM_ORIGIN_X + p.x, z = OWNER_ROOM_ORIGIN_Z + p.z;
      item.collider.minX = x - halfWidth(item);
      item.collider.maxX = x + halfWidth(item);
      item.collider.minZ = z - halfDepth(item);
      item.collider.maxZ = z + halfDepth(item);
    }
  }

  get(id: PieceId) {
    const item = this.items.find(p => p.id === id);
    if (!item) throw new Error('Perabot tidak tersedia: ' + id);
    return item;
  }

  get seat() { return worldPoint(this.get('chair'), 0, 0, Math.PI); }
  get stand() { return worldPoint(this.get('chair'), 0, 0.76, Math.PI); }
  isSeated(x: number, z: number) {
    const seat = this.seat;
    return Math.hypot(seat.x - x, seat.z - z) < 0.35;
  }

  snapshot(): Layout {
    const layout: Layout = {};
    for (const { id, x, z, turn } of this.items) layout[id] = { x, z, turn };
    return layout;
  }

  restore(layout: Layout) {
    for (const item of this.items) this.move(item, layout[item.id] ?? item.initial);
  }

  load(layout?: Layout) {
    this.setEditing(true);
    this.applySaved(layout);
    this.setEditing(false);
  }

  private applySaved(layout?: Layout) {
    this.saved = layout;
    const poses = readLayout(layout);
    this.restore(poses);
    if (!Object.keys(poses).length) return;
    // Saat upgrade, utamakan posisi lama dan cari tempat kosong untuk barang baru.
    for (const item of this.items) {
      if (poses[item.id] || !placementError(item, this.items, this.house)) continue;
      const candidate = { ...item };
      outer: for (let z = -2.2; z <= 2.3; z += 0.25) {
        for (let x = -3; x <= 3 + (this.house - 1) * OWNER_ROOM_ANNEX_WIDTH; x += 0.25) {
          candidate.x = x;
          candidate.z = z;
          if (!placementError(candidate, this.items, this.house) &&
            !accessError(this.items.map(p => p === item ? candidate : p), this.house)) {
            this.move(item, candidate);
            break outer;
          }
        }
      }
    }
    if (this.items.some(p => placementError(p, this.items, this.house)) || accessError(this.items, this.house)) {
      this.restore({});
    }
  }
}
