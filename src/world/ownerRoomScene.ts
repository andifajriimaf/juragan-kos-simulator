import * as THREE from 'three';
import type { FurnitureSlot, OwnerRoomState } from '../types.ts';
import { FURNITURE_SLOTS, EXTERIOR_OWNER_DOOR_POS, OWNER_ROOM_ORIGIN_X, OWNER_ROOM_ORIGIN_Z } from '../game/core/ownerRoom.ts';
import { tagInteractable } from './kosUtils.ts';

type VariantMap = Map<string, THREE.Object3D>;

function std(color: number, roughness = 0.82, metalness = 0, emissive?: number, emissiveIntensity?: number) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  if (emissive !== undefined) {
    mat.emissive = new THREE.Color(emissive);
    mat.emissiveIntensity = emissiveIntensity ?? 1;
  }
  return mat;
}

function box(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  cast = true,
  receive = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}

function buildBed(): THREE.Group {
  const g = new THREE.Group();
  const wood = std(0x7c4a24, 0.78);
  const sheet = std(0xf1e3c8, 0.92);
  const blanket = std(0x3b82a0, 0.9);
  const pillow = std(0xfffaf0, 0.95);
  box(g, 1.28, 0.3, 2.16, 0, 0.18, 0, wood);
  box(g, 1.2, 0.16, 2.04, 0, 0.42, 0, sheet);
  box(g, 1.18, 0.08, 1.28, 0, 0.53, 0.36, blanket);
  box(g, 0.62, 0.13, 0.34, 0, 0.57, -0.8, pillow);
  box(g, 1.3, 0.52, 0.09, 0, 0.48, -1.1, wood);
  return g;
}

function buildDesk(): THREE.Group {
  const g = new THREE.Group();
  const wood = std(0x9a6435, 0.74);
  const dark = std(0x5b3719, 0.8);
  const paper = std(0xf3ead7, 0.95);
  box(g, 1.12, 0.07, 0.58, 0, 0.74, 0, wood);
  box(g, 0.07, 0.72, 0.05, -0.48, 0.37, -0.24, dark);
  box(g, 0.07, 0.72, 0.05, 0.48, 0.37, -0.24, dark);
  box(g, 0.07, 0.72, 0.05, -0.48, 0.37, 0.24, dark);
  box(g, 0.07, 0.72, 0.05, 0.48, 0.37, 0.24, dark);
  box(g, 0.46, 0.04, 0.28, -0.18, 0.79, 0.02, paper);
  box(g, 0.42, 0.18, 0.06, 0.34, 0.86, -0.15, dark);
  return g;
}

function buildWardrobe(): THREE.Group {
  const g = new THREE.Group();
  const wood = std(0x8b5a2b, 0.76);
  const trim = std(0x5d3818, 0.78);
  const mirror = std(0xbfe3f2, 0.18, 0.5);
  box(g, 0.58, 2.0, 1.16, 0, 1.0, 0, wood);
  box(g, 0.62, 0.08, 1.2, 0, 2.02, 0, trim);
  box(g, 0.03, 1.7, 0.03, 0.3, 1.02, 0, trim);
  box(g, 0.03, 0.12, 1.0, -0.3, 1.0, 0, mirror);
  box(g, 0.05, 0.18, 0.05, -0.32, 1.02, 0.32, trim);
  box(g, 0.05, 0.18, 0.05, -0.32, 1.02, -0.32, trim);
  return g;
}

function buildRug(): THREE.Group {
  const g = new THREE.Group();
  const outer = std(0x9a4f3d, 0.96);
  const inner = std(0xe7c9a5, 0.96);
  const accent = std(0xc98b52, 0.96);
  box(g, 2.3, 0.025, 1.55, 0, 0.02, 0, outer, false, true);
  box(g, 1.9, 0.03, 1.16, 0, 0.026, 0, inner, false, true);
  box(g, 1.42, 0.035, 0.72, 0, 0.03, 0, accent, false, true);
  return g;
}

function buildFan(): THREE.Group {
  const g = new THREE.Group();
  const body = std(0x475569, 0.45, 0.35);
  const blade = std(0x93c5fd, 0.55);
  box(g, 0.46, 0.08, 0.46, 0, 0.04, 0, body);
  box(g, 0.08, 0.95, 0.08, 0, 0.52, 0, body);
  const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.16, 18), body);
  cage.rotation.x = Math.PI / 2;
  cage.position.set(0, 1.12, 0.06);
  cage.castShadow = true;
  g.add(cage);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), body);
  hub.position.set(0, 1.12, 0.16);
  g.add(hub);
  for (let i = 0; i < 3; i++) {
    const b = box(g, 0.1, 0.48, 0.025, 0, 1.12, 0.17, blade, false, false);
    b.rotation.z = (i * Math.PI * 2) / 3;
    b.position.x = -Math.sin((i * Math.PI * 2) / 3) * 0.15;
    b.position.y = 1.12 + Math.cos((i * Math.PI * 2) / 3) * 0.15;
  }
  return g;
}

export class OwnerRoomScene {
  public readonly group = new THREE.Group();
  private readonly variants: Record<FurnitureSlot, VariantMap> = {
    bed: new Map(),
    desk: new Map(),
    wardrobe: new Map(),
    rug: new Map(),
    cooling: new Map(),
  };

  constructor() {
    this.group.name = 'ownerRoomGroup';
    this.group.position.set(OWNER_ROOM_ORIGIN_X, 0, OWNER_ROOM_ORIGIN_Z);
    this.group.visible = false;
    this.buildShell();
    this.buildSlots();
  }

  private buildShell(): void {
    const g = this.group;
    const wall = std(0xf5e6c8, 0.92);
    const wallTrim = std(0xd9c3a0, 0.88);
    const floorMat = std(0xc8925c, 0.86);
    const floorTrim = std(0x8f5a2f, 0.84);
    const darkWood = std(0x5c371b, 0.78);
    const glass = std(0xa5d8f3, 0.12, 0.15, 0x93c5fd, 0.55);

    // Floor + skirting.
    box(g, 7.2, 0.1, 5.4, 0, -0.03, 0, floorMat, false, true);
    box(g, 7.1, 0.1, 0.1, 0, 0.06, -2.55, floorTrim, false, true);
    box(g, 0.1, 0.1, 5.2, -3.5, 0.06, 0, floorTrim, false, true);
    box(g, 0.1, 0.1, 5.2, 3.5, 0.06, 0, floorTrim, false, true);

    // Back, left, right walls (front wall left open for cutaway camera).
    box(g, 7.2, 3.0, 0.12, 0, 1.5, -2.62, wall);
    box(g, 0.12, 3.0, 5.4, -3.56, 1.5, 0, wall);
    box(g, 0.12, 3.0, 5.4, 3.56, 1.5, 0, wall);
    // Front corner posts + beam.
    box(g, 0.2, 3.0, 0.2, -3.48, 1.5, 2.56, wallTrim);
    box(g, 0.2, 3.0, 0.2, 3.48, 1.5, 2.56, wallTrim);
    box(g, 7.2, 0.18, 0.18, 0, 2.92, 2.56, wallTrim);

    // Warm window on back wall.
    box(g, 1.7, 1.25, 0.04, 0, 1.75, -2.53, glass, false, false);
    box(g, 1.88, 0.09, 0.14, 0, 2.4, -2.5, darkWood);
    box(g, 1.88, 0.09, 0.14, 0, 1.1, -2.5, darkWood);
    box(g, 0.09, 1.38, 0.14, -0.9, 1.75, -2.5, darkWood);
    box(g, 0.09, 1.38, 0.14, 0.9, 1.75, -2.5, darkWood);
    box(g, 0.05, 1.25, 0.06, 0, 1.75, -2.49, darkWood);
    box(g, 1.7, 0.05, 0.06, 0, 1.75, -2.49, darkWood);
    box(g, 2.06, 0.1, 0.26, 0, 2.48, -2.44, wallTrim);
    // Curtains.
    const curtain = std(0xe8b98a, 0.94);
    box(g, 0.26, 1.38, 0.06, -0.96, 1.72, -2.42, curtain, false, false);
    box(g, 0.26, 1.38, 0.06, 0.96, 1.72, -2.42, curtain, false, false);

    // Interior exit door on front edge.
    const doorGroup = new THREE.Group();
    doorGroup.position.set(0, 0, 2.54);
    box(doorGroup, 0.1, 2.24, 0.16, -0.52, 1.12, 0, darkWood);
    box(doorGroup, 0.1, 2.24, 0.16, 0.52, 1.12, 0, darkWood);
    box(doorGroup, 1.14, 0.1, 0.16, 0, 2.2, 0, darkWood);
    const panel = box(doorGroup, 0.9, 2.08, 0.08, 0, 1.04, 0, std(0x2f6f5e, 0.72));
    box(doorGroup, 0.68, 0.8, 0.03, 0, 1.38, -0.055, std(0x275c4f, 0.74));
    box(doorGroup, 0.68, 0.72, 0.03, 0, 0.52, -0.055, std(0x275c4f, 0.74));
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), std(0xf5c542, 0.3, 0.7));
    knob.position.set(0.34, 1.02, -0.09);
    doorGroup.add(knob);
    panel.userData.noOcclusion = true;
    tagInteractable(doorGroup, {
      id: 'owner_room_exit_door',
      kind: 'owner_room_exit',
      label: 'Keluar Kamar Pemilik',
    });
    g.add(doorGroup);

    // Warm ambient light inside room.
    const lamp = new THREE.PointLight(0xffe2b0, 1.5, 11, 1.4);
    lamp.position.set(0, 2.45, 0.2);
    g.add(lamp);
    const ceilingPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.05, 16), std(0xfff3d6, 0.5, 0, 0xffe0a3, 0.8));
    ceilingPlate.position.set(0, 2.82, 0.2);
    g.add(ceilingPlate);
  }

  private buildSlots(): void {
    const addVariant = (slot: FurnitureSlot, id: string, obj: THREE.Object3D, x: number, z: number, rotY = 0) => {
      obj.position.set(x, 0, z);
      obj.rotation.y = rotY;
      obj.name = `owner_room_slot_${slot}_${id}`;
      this.group.add(obj);
      this.variants[slot].set(id, obj);
    };
    addVariant('bed', 'basic_bed', buildBed(), -2.18, -1.15);
    tagInteractable(this.variants.bed.get('basic_bed')!, {
      id: 'owner_room_bed',
      kind: 'owner_room_bed',
      label: 'Tidur (Lanjut ke Pagi)',
    });
    addVariant('desk', 'basic_desk', buildDesk(), 2.45, -1.88);
    addVariant('wardrobe', 'basic_wardrobe', buildWardrobe(), 3.1, 0.25);
    addVariant('rug', 'basic_rug', buildRug(), -0.15, 0.35);
    addVariant('cooling', 'basic_fan', buildFan(), 2.55, 1.55, -0.4);
  }

  public refresh(state: OwnerRoomState): void {
    for (let i = 0; i < FURNITURE_SLOTS.length; i++) {
      const slot = FURNITURE_SLOTS[i];
      const equipped = state.equippedItems[slot] ?? null;
      const map = this.variants[slot];
      map.forEach((obj, id) => {
        obj.visible = id === equipped;
      });
    }
  }

  public getInteractables(): THREE.Object3D[] {
    const list: THREE.Object3D[] = [];
    this.group.traverse((child) => {
      if (child.userData.interactable && child.parent === this.group) list.push(child);
    });
    return list;
  }
}

/** Door on the Blok A veranda wall that leads into the owner's private room. */
export function buildExteriorOwnerDoor(scene: THREE.Scene, interactables: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  g.name = 'exteriorOwnerDoor';
  g.position.set(EXTERIOR_OWNER_DOOR_POS.x, EXTERIOR_OWNER_DOOR_POS.y, EXTERIOR_OWNER_DOOR_POS.z);
  const frame = std(0x5c371b, 0.78);
  const doorMat = std(0x2f6f5e, 0.72);
  const panelMat = std(0x275c4f, 0.74);
  const brass = std(0xf5c542, 0.3, 0.7);
  box(g, 0.07, 2.12, 0.14, -0.33, -0.04, 0, frame);
  box(g, 0.07, 2.12, 0.14, 0.33, -0.04, 0, frame);
  box(g, 0.73, 0.08, 0.14, 0, 0.98, 0, frame);
  box(g, 0.62, 2.0, 0.07, 0, -0.1, 0.01, doorMat);
  box(g, 0.46, 0.74, 0.025, 0, 0.2, 0.055, panelMat);
  box(g, 0.46, 0.66, 0.025, 0, -0.56, 0.055, panelMat);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), brass);
  knob.position.set(0.22, -0.15, 0.07);
  g.add(knob);
  tagInteractable(g, {
    id: 'owner_room_entry_door',
    kind: 'owner_room_entry',
    label: 'Masuk Kamar Pemilik',
  });
  scene.add(g);
  interactables.push(g);
  return g;
}
