import { supportedBy, type ArtId, faceFor, wallPose } from '../game/core/ownerWallFaces.ts';
import * as THREE from 'three';
import { doorSides, accessError, halfDepth, halfWidth, placementError, readLayout, worldPoint,
  type Item, type Layout, type PieceId, type Placement } from '../game/core/ownerDecor.ts';
import { ownerRoomSize, OWNER_ROOM_ANNEX_WIDTH, OWNER_ROOM_ORIGIN_X, OWNER_ROOM_ORIGIN_Z } from '../game/core/ownerRoom.ts';
import { addDoorDetail, buildPartition } from './ownerPartitionModel';
import { isDoor, panelSpan, isPartitionId, nextPartitionId, PARTITIONS, partitionKind, type PartitionId, type PartitionKind } from '../game/core/ownerPartitions.ts';
import { batchFurniturePalette, batchDecor, batchOwnerHouseParts } from './ownerHouseBatch';
import { mountChoices, resolveMount } from '../game/core/ownerMounts.ts';
import { isOwnedId, OWNER_FURNITURE_CATALOG, readOwnerFurniture, type OwnedId, type OwnedFurniture, type OwnerFurnitureInventory, type FurnitureSku, type FurnitureSpec } from '../game/core/ownerFurniture.ts';
import { activityFor, activityLabels } from '../game/core/ownerLife.ts';
import { tagInteractable } from './kosUtils';
import type { AABB } from './KosWorld';

export interface Furniture extends Item {
  root: THREE.Group;
  sku?: FurnitureSku;
  initial: Placement;
  yaw: number;
  collider?: AABB;
  jamb?: AABB;
  doors?: THREE.Mesh[];
  art?: THREE.Group[];
}

const props: Partial<Record<PieceId, [number, number]>> = {
  chair: [0.46, 0.46], slippers: [0.29, 0.31], rug: [2.4, 1.55], bin: [0.24, 0.24],
  powerStrip: [0.5, 0.15], mat: [1.74, 1.25],
};

export class OwnerLayout {
  baseTargets: readonly THREE.Object3D[] = [];
  readonly indoorTargets: THREE.Object3D[] = [];
  readonly items: Furniture[] = [];
  readonly partitions: Furniture[] = [];
  readonly colliders: AABB[] = [];
  saved?: Layout;
  savedInventory?: OwnerFurnitureInventory;
  inventory: OwnerFurnitureInventory = readOwnerFurniture(undefined);
  factory?: (sku: FurnitureSku) => THREE.Group;
  wallParent?: (wall: 'left' | 'right' | 'back') => THREE.Group;
  onWindowChanged?: (replaced: boolean) => void;
  get warehouse() { return this.inventory.items.filter(p => !this.items.some(q => q.id === p.id)); }

  private readonly staticRoot = new THREE.Group();
  private unbatch?: () => void;

  constructor(private readonly group: THREE.Group, readonly house: number) {
    group.add(this.staticRoot);
  }

  setEditing(editing: boolean) {
    if (editing) {
      for (const panel of this.partitions) {
        panel.root.scale.y = 1;
        if (panel.art) for (const root of panel.art) root.visible = true;
        panel.art = undefined;
        if(panel.doors) {
          panel.doors[0].position.x=-.75;
          panel.doors[1].position.x=.75;
        }
      }
      this.unbatch?.();
      this.unbatch = undefined;
    } else if (!this.unbatch) {
      for (const panel of this.partitions) {
        const attached = this.items.filter(q => supportedBy(q.anchor,panel.id));
        panel.art = this.items.filter(q=>attached.includes(q) ||
          (q.mount==='surface' && attached.some(a=>a.id===q.anchor))).map(q=>q.root);
      }
      this.indoorTargets.length = 0;
      this.indoorTargets.push(...this.baseTargets);
      for (const item of this.items) {
        const action = activityFor(item.id, item.sku);
        if (!action) continue;
        tagInteractable(item.root, { id: 'home-' + item.id, kind: 'owner_room_activity', label: item.sku==='tub'?'Berendam':activityLabels[action] });
        this.indoorTargets.push(item.root);
      }
      this.unbatch = batchDecor(this.staticRoot);
    }
  }

  readonly add = (id: PieceId, root: THREE.Group, x: number, z: number, yaw: number,
    footprint?: readonly [number, number], solid = !!footprint) => {
    const size = footprint ?? props[id];
    if (!size) throw new Error('Ukuran perabot belum diatur: ' + id);
    const collider = solid ? { minX: 0, maxX: 0, minZ: 0, maxZ: 0 } : undefined;
    if (collider) this.colliders.push(collider);
    root.name = id;
    if(!isOwnedId(id) && !isPartitionId(id))batchFurniturePalette(root);
    batchOwnerHouseParts(root);
    const interactive = id === 'bed' || id === 'desk' || isPartitionId(id) || !!activityFor(id);
    (interactive ? this.group : this.staticRoot).add(root);
    const initial = { x, z, turn: 0 };
    const item = { id, root, initial, yaw, ...initial, width: size[0], depth: size[1],
      solid: !!collider, collider };
    this.items.push(item);
    this.move(item, initial);
    return item as Furniture;
  };

  addArt(id: ArtId, model: THREE.Object3D, anchor: string, width: number, height: number, depth: number) {
    const root = new THREE.Group();
    root.add(model);
    const item = this.add(id,root,0,0,0,[width,depth],false);
    item.mount = 'wall';
    item.height = height;
    item.initial.anchor = anchor;
    this.move(item,item.initial);
    item.initial = { x:item.x,z:item.z,turn:item.turn,anchor };
  }

  move(item: Furniture, p: Placement) {
    if (item.mount && item.mount !== 'floor') {
      item.anchor = p.anchor;
      item.offset = p.offset;
      item.inset = p.inset;
      let pose = resolveMount(item, this.items, this.house);
      if (!pose && item.initial.anchor) {
        item.anchor = item.initial.anchor;
        pose = resolveMount(item,this.items,this.house);
      }
      if (pose) {
        item.x = pose.x; item.z = pose.z; item.turn = pose.turn;
        const parent = pose.roomWall ? this.wallParent?.(pose.roomWall) :
          item.mount === 'wall' || item.mount === 'surface' ? this.group : undefined;
        item.root.visible = true;
        if (parent && item.root.parent !== parent) parent.add(item.root);
        // Mount poses are room-local. Only a nested wall adds another transform.
        const offset = parent && parent !== this.group ? parent.position : undefined;
        item.root.position.set(pose.x - (offset?.x ?? 0), pose.y - (offset?.y ?? 0), pose.z - (offset?.z ?? 0));
        item.root.rotation.y = pose.turn * Math.PI / 2;
      }
      if(item.mount==='wall' && item.top!==undefined)
        for(const child of this.items) if(child.mount==='surface' && child.anchor===item.id) this.move(child,child);
      this.onWindowChanged?.(this.items.some(q => q.mount === 'window'));
      return;
    }
    if (isPartitionId(item.id) && Object.hasOwn(p,'span')) {
      const kind = partitionKind(item.id);
      if (kind) {
        item.span = panelSpan(kind,p.span);
        item.width = item.span ?? PARTITIONS[kind].width;
        item.root.scale.x = item.width / PARTITIONS[kind].width;
      }
    }
    item.x = p.x;
    item.z = p.z;
    item.turn = p.turn;
    item.anchor = undefined;
    item.root.position.set(p.x, 0, p.z);
    item.root.rotation.y = item.yaw + p.turn * Math.PI / 2;
    if (item.collider) {
      const x = OWNER_ROOM_ORIGIN_X + p.x, z = OWNER_ROOM_ORIGIN_Z + p.z;
      if (item.jamb) {
        const sides=doorSides(item);
        for(let i=0;i<2;i++){
          const box = i===0 ? item.collider : item.jamb, side=sides[i];
          box.minX = OWNER_ROOM_ORIGIN_X + side.x - halfWidth(side);
          box.maxX = OWNER_ROOM_ORIGIN_X + side.x + halfWidth(side);
          box.minZ = OWNER_ROOM_ORIGIN_Z + side.z - halfDepth(side);
          box.maxZ = OWNER_ROOM_ORIGIN_Z + side.z + halfDepth(side);
        }
        return;
      }
      item.collider.minX = x - halfWidth(item);
      item.collider.maxX = x + halfWidth(item);
      item.collider.minZ = z - halfDepth(item);
      item.collider.maxZ = z + halfDepth(item);
    }
    // A tabletop decoration follows its supporting furniture including rotation.
    for (const q of this.items) if ((q.mount === 'surface' && q.anchor === item.id) || supportedBy(q.anchor,item.id)) this.move(q, q);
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
    for (const { id, x, z, turn, anchor, span, offset, inset } of this.items) layout[id] = { x, z, turn, ...(inset?{inset}:{}), ...(offset ? {offset} : {}), ...(span ? {span} : {}), ...(anchor ? { anchor } : {}) };
    return layout;
  }

  private putOwned(p: OwnedFurniture, pose: Placement) {
    if (!this.factory) return;
    const spec: FurnitureSpec = OWNER_FURNITURE_CATALOG[p.sku];
    const item = this.add(p.id, this.factory(p.sku), pose.x, pose.z, 0, [spec.width, spec.depth], spec.solid);
    item.sku = p.sku;
    if (activityFor(p.id, p.sku) || ['ambient','gardenLight','wallLight','bedLight','pendant','candle','chandelier','coralLamp','ceilingFan','lantern','rattanLamp'].includes(p.sku)) this.group.add(item.root);
    item.flat = spec.flat;
    item.label = spec.name;
    item.mount = spec.mount;
    item.height = spec.height;
    item.top = spec.top;
    this.move(item, pose);
    return item;
  }

  private putPartition(id: PartitionId, kind: PartitionKind, pose: Placement) {
    const spec = PARTITIONS[kind];
    const item = this.add(id, buildPartition(kind), pose.x, pose.z, 0, [spec.width, spec.depth]);
    item.label = spec.label;
    item.height = spec.height;
    if (isDoor(kind)) {
      item.jamb={minX:0,maxX:0,minZ:0,maxZ:0};
      this.colliders.push(item.jamb);
      if (kind !== 'arch') {
        const glass = kind === 'glass';
        const mat=new THREE.MeshStandardMaterial({color:glass ? 0xb4e0dc : kind === 'wood' ? 0xb37649 : 0x618776,
          roughness:glass ? .17 : .8, transparent:glass, opacity:glass ? .5 : 1, depthWrite:!glass});
        item.doors=[-1,1].map(dir=>{
          const leaf=new THREE.Mesh(new THREE.BoxGeometry(.5,2.17,.08),mat);
          leaf.position.set(dir*.75,1.085,0);
          if (kind !== 'door') addDoorDetail(leaf,dir,glass);
          item.root.add(leaf);
          return leaf;
        });
      }
    }
    this.partitions.push(item);
    this.move(item, pose);
    return item;
  }

  drawWall(pose: Placement) {
    const id = nextPartitionId('wall', this.partitions);
    const span = panelSpan('wall',pose.span);
    if (!id || !span) return;
    return this.putPartition(id,'wall',{...pose,span});
  }

  installPartition(kind: PartitionKind) {
    const id = nextPartitionId(kind, this.partitions);
    if (!id) return;
    const { centerX, centerZ, right, back } = ownerRoomSize(this.house);
    const candidate: Item = { id, ...PARTITIONS[kind], x: 0, z: 0, turn: 0, solid: true };
    const trial = [...this.items, candidate];
    // Utamakan area tengah, lalu cari ruang kosong dekat dinding.
    const fits = (x: number, z: number) => {
      candidate.x = Math.round(x * 10) / 10;
      candidate.z = Math.round(z * 10) / 10;
      return !placementError(candidate, this.items, this.house) &&
        !this.items.some(q => q.mount && q.mount !== 'floor' && placementError(q, trial, this.house));
    };
    if (fits(centerX, centerZ) && !accessError(trial, this.house)) return this.putPartition(id, kind, candidate);
    for (let turn = 0; turn < 2; turn++) {
      candidate.turn = turn;
      for (let z = back + 0.3; z <= 2.4; z += 0.2) {
        for (let x = -3.4; x < right; x += 0.2) {
          if (fits(x, z)) return this.putPartition(id, kind, candidate);
        }
      }
    }
  }

  store(id: OwnedId | PartitionId) {
    for (const child of [...this.items]) if (child.anchor === id || supportedBy(child.anchor,id)) {
      if (isOwnedId(child.id)) this.store(child.id);
      else this.move(child,child.initial);
    }
    const i = this.items.findIndex(p => p.id === id);
    if (i < 0) return;
    const [item] = this.items.splice(i, 1);
    if (isPartitionId(id)) this.partitions.splice(this.partitions.indexOf(item), 1);
    if (item.collider) this.colliders.splice(this.colliders.indexOf(item.collider), 1);
    if(item.jamb) this.colliders.splice(this.colliders.indexOf(item.jamb),1);
    item.root.removeFromParent();
    // The models can share room materials; dispose only their unique geometry.
    const materials = new Set<THREE.Material>();
    item.root.traverse(obj => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.geometry.dispose();
      if (item.root.userData.ownMaterials) for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) materials.add(mat);
    });
    for (const material of materials) material.dispose();
    this.onWindowChanged?.(this.items.some(q => q.mount === 'window'));
  }

  install(id: OwnedId) {
    const p = this.warehouse.find(q => q.id === id);
    if (p) return this.findSpace(p);
  }

  preview(sku: FurnitureSku, index = 0, allowBlocked=true) {
    const id: OwnedId = `owned-${this.inventory.nextId+index}`;
    if (!isOwnedId(id) || this.items.some(q => q.id === id)) return;
    return this.findSpace({ id, sku }, allowBlocked);
  }

  private freeWallPose(item: Item) {
    const keys = ['back','left','right',...this.partitions.flatMap(q=>[q.id+'+',q.id+'-'])];
    for (const key of keys) {
      const face = faceFor(key,this.items,this.house);
      if (!face) continue;
      for (const y of [1.5,2.1,1,.5,2.5]) {
        for (let u=face.min+item.width/2+.01;u<face.max;u+=.2) {
          const pose = wallPose(face,item,u,y);
          if (pose && !placementError({...item,...pose},this.items,this.house)) return pose;
        }
      }
    }
  }

  private findSpace(p: OwnedFurniture, trial = false) {
    const { id } = p;
    const spec: FurnitureSpec = OWNER_FURNITURE_CATALOG[p.sku];
    if (spec.mount !== 'floor') {
      const item = { id, sku:p.sku, ...spec, label: spec.name, x: 0, z: 0, turn: 0 };
      for (const pose of mountChoices(item, this.items, this.house)) {
        if (!placementError({ ...item, ...pose }, this.items, this.house)) return this.putOwned(p, pose);
      }
      if (spec.mount === 'wall') {
        const pose = this.freeWallPose(item);
        if (pose) return this.putOwned(p,pose);
      }
      return;
    }
    // Try visible spots by the rug first. A trial can be moved before checkout,
    // so avoid a flood fill at every candidate in a crowded room.
    if (trial) {
      for (const x of [1.55, -1.55, 0]) {
        const candidate = { id, sku:p.sku, ...spec, x, z: x ? 0.9 : 0, turn: 0 };
        if (!placementError(candidate, this.items, this.house) &&
          !accessError([...this.items, candidate], this.house)) return this.putOwned(p, candidate);
      }
    }
    for (let turn = 0; turn < 2; turn++) {
      for (let z = -2.25 - ownerRoomSize(this.house).extraDepth; z <= 2.25; z += .15) {
        for (let x = -3.25; x <= 3.25 + (this.house - 1) * OWNER_ROOM_ANNEX_WIDTH; x += .15) {
          const candidate = { id, sku:p.sku, ...spec, label: spec.name, x: Math.round(x * 20) / 20, z: Math.round(z * 20) / 20, turn };
          if (!placementError(candidate, this.items, this.house) &&
            !this.items.some(q => q.mount && q.mount !== 'floor' && placementError(q,[...this.items,candidate],this.house)) &&
            (trial || !accessError([...this.items, candidate], this.house))) return this.putOwned(p, candidate);
        }
      }
    }
  }

  /** Move an attached item to the next compatible free slot. */
  cycleMount(item: Furniture): boolean {
    const choices = mountChoices(item, this.items, this.house);
    const i = choices.findIndex(c => c.anchor === item.anchor && (c.offset??0)===(item.offset??0));
    for (let n = 1; n < choices.length; n++) {
      const pose = choices[(i+n+choices.length)%choices.length];
      if (!placementError({ ...item, ...pose }, this.items, this.house)) {
        this.move(item, pose);
        return true;
      }
    }
    return false;
  }

  mountLabel(item: Furniture) { return resolveMount(item, this.items, this.house)?.label ?? ''; }

  restore(layout: Layout) {
    for (const item of [...this.partitions]) {
      if (isPartitionId(item.id) && !layout[item.id]) this.store(item.id);
    }
    for (const [id, pose] of Object.entries(layout)) {
      const kind = partitionKind(id);
      if (kind && isPartitionId(id) && pose && !this.partitions.some(p => p.id === id)) this.putPartition(id, kind, pose);
    }
    // Remove attachments first; restoring in two passes prevents orphaned objects.
    for (const item of [...this.items]) {
      if (!isOwnedId(item.id)) continue;
      // IDs are local to a save slot. Reuse only the same catalogue model.
      const sameModel = this.inventory.items.some(p => p.id === item.id && p.sku === item.sku);
      if (!sameModel || !layout[item.id] || (item.mount && item.mount !== 'floor')) this.store(item.id);
    }
    for (const item of this.items) if (!item.mount || item.mount === 'floor') {
      const pose = layout[item.id] ?? item.initial;
      this.move(item,isPartitionId(item.id) ? {...pose,span:pose.span} : pose);
    }
    for (const item of this.items) if (item.mount === 'wall') this.move(item, layout[item.id] ?? item.initial);
    const warehouse = [...this.warehouse].sort((a,b)=>
      Number(OWNER_FURNITURE_CATALOG[a.sku].mount==='surface')-Number(OWNER_FURNITURE_CATALOG[b.sku].mount==='surface'));
    for (const p of warehouse) {
      const pose = layout[p.id];
      if (pose && OWNER_FURNITURE_CATALOG[p.sku].mount === 'floor') this.putOwned(p, pose);
    }
    for (const p of warehouse) {
      const pose = layout[p.id], spec: FurnitureSpec = OWNER_FURNITURE_CATALOG[p.sku];
      if (!pose || spec.mount === 'floor') continue;
      const candidate = { id:p.id, ...spec, ...pose };
      if (!placementError(candidate, this.items, this.house)) this.putOwned(p, pose);
    }
  }

  load(layout?: Layout, inventory?: OwnerFurnitureInventory) {
    this.setEditing(true);
    this.savedInventory = inventory;
    this.inventory = readOwnerFurniture(inventory);
    this.saved = layout;
    const poses = readLayout(layout);
    // Legacy TVs shared a desk position. Restore the room before finding floor space.
    const legacyTVs = this.inventory.items.filter(p => p.sku === 'tv' && poses[p.id]?.anchor);
    for (const p of legacyTVs) delete poses[p.id];
    this.applySaved(poses);
    for (const p of legacyTVs) this.install(p.id);
    this.setEditing(false);
  }

  // Prioritaskan dekor tersimpan. Perabot baru bisa menutup akses tanpa menabrak
  // perabot lain, misalnya kabinet yang menghalangi titik bangun di kaki kasur.
  private fitNewFurniture(poses: Layout) {
    const placed = this.items.filter(p => poses[p.id] || p.mount === 'wall');
    // Barang baru tidak bisa membuka jalan yang sudah tertutup di save lama.
    // Hindari mencoba seluruh grid untuk setiap barang dalam kondisi ini.
    const mode = accessError(placed, this.house) ? 'restore' : 'edit';
    if (mode === 'restore' && accessError(placed, this.house, mode)) return;
    for (const item of this.items) {
      if (poses[item.id] || item.mount === 'wall') continue;
      const candidate = { ...item };
      const trial = [...placed, candidate];
      const fits = () => !placementError(candidate, trial, this.house) &&
        !placed.some(p => p.mount && p.mount !== 'floor' && placementError(p, trial, this.house)) &&
        !accessError(trial, this.house, mode);
      if (!fits()) {
        outer: for (let z = -2.2 - ownerRoomSize(this.house).extraDepth; z <= 2.3; z += 0.25) {
          for (let x = -3; x <= 3 + (this.house - 1) * OWNER_ROOM_ANNEX_WIDTH; x += 0.25) {
            candidate.x = x;
            candidate.z = z;
            if (fits()) {
              this.move(item, candidate);
              break outer;
            }
          }
        }
      }
      placed.push(item);
    }
  }

  private applySaved(poses: Layout) {
    this.restore(poses);
    if (!Object.keys(poses).length) return;
    // Old saves could place a wardrobe over a fixed clock or hooks.
    // Move only that newly editable decoration, preserving the player's layout.
    for (const item of this.items) {
      if (item.mount !== 'wall' || poses[item.id] || !item.initial.anchor) continue;
      if (placementError(item,this.items,this.house)) {
        const pose = this.freeWallPose(item);
        if (pose) this.move(item,pose);
      }
    }
    const overlaps = () => this.items.some(p => placementError(p, this.items, this.house));
    if (this.items.some(p => !poses[p.id])) {
      if (!overlaps() && !accessError(this.items, this.house)) return;
      this.fitNewFurniture(poses);
    }
    if (overlaps() || accessError(this.items, this.house, 'restore')) {
      this.restore({});
      // Invalid legacy/upgrade layouts cannot lose purchased inventory.
      // Restore any extras that still fit the default room; rest stay in storage.
      const pending = [...this.warehouse].sort((a,b)=>Number(OWNER_FURNITURE_CATALOG[a.sku].mount!=='floor')-Number(OWNER_FURNITURE_CATALOG[b.sku].mount!=='floor'));
      for (const p of pending) {
        const pose = poses[p.id];
        if (!pose) continue;
        const spec: FurnitureSpec = OWNER_FURNITURE_CATALOG[p.sku];
        const candidate = { id: p.id, sku:p.sku, ...spec, ...pose };
        if (!placementError(candidate, this.items, this.house) && !accessError([...this.items, candidate], this.house))
          this.putOwned(p, pose);
      }
    }
  }
}
