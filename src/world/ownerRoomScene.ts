import * as THREE from 'three';
import type { InteractableInfo } from '../types.ts';
import type { OwnerRoomState } from '../game/save/saveState.ts';
import { toStagePoint } from '../ui/interactions/touchPick.ts';

export const OWNER_ENTRY: InteractableInfo = {
  id: 'owner-room-entry', kind: 'zone_portal_kos', label: 'Masuk Kamar Pemilik Kos',
};

// The house faces -Z. Keep the interaction origin at the reachable porch gate
// while the actual ray target covers the wooden door behind the fence.
export function ownerDoorTarget(): THREE.Mesh {
  const shape = new THREE.BoxGeometry(1.12, 2.22, 0.12);
  shape.translate(0, 0.28, 1.62);
  const target = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ visible: false }));
  target.position.set(-12.65, 1, 18.56);
  target.userData.interactable = OWNER_ENTRY;
  return target;
}

function shadeFaces(geometry: THREE.BufferGeometry): void {
  const normal = geometry.getAttribute('normal');
  const colors = new Float32Array(normal.count * 3);
  for (let i = 0; i < normal.count; i++) {
    const light = 0.82 + 0.16 * normal.getY(i) + 0.07 * normal.getZ(i) - 0.05 * normal.getX(i);
    colors.fill(light, i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

export class OwnerRoomScene {
  readonly ownerRoomGroup = new THREE.Group();
  private readonly camera = new THREE.OrthographicCamera(-4, 4, 3, -3, 0.1, 40);
  private readonly bed = new THREE.Group();
  private readonly desk = new THREE.Group();
  private readonly fan = new THREE.Group();
  private readonly door = new THREE.Group();
  private readonly cube = new THREE.BoxGeometry();
  private readonly materials = new Map<number, THREE.MeshBasicMaterial>();
  private readonly background = new THREE.Color(0x473330);
  private readonly hidden: THREE.Object3D[] = [];
  private previousBackground: THREE.Scene['background'] = null;
  private readonly panel = document.createElement('div');
  private readonly sleepButton = document.createElement('button');
  private readonly input = new AbortController();
  private readonly ray = new THREE.Raycaster();
  private readonly point = new THREE.Vector2();
  private readonly targets = [this.bed, this.door];
  private readonly hits: THREE.Intersection[] = [];
  private previousZ = '';
  private needsRender = true;

  private readonly scene: THREE.Scene;
  private readonly container: HTMLElement;
  private readonly exit: () => void;
  private readonly sleep: () => void;

  constructor(scene: THREE.Scene, container: HTMLElement, exit: () => void, sleep: () => void) {
    this.scene = scene;
    this.container = container;
    this.exit = exit;
    this.sleep = sleep;
    const group = this.ownerRoomGroup;
    group.name = 'ownerRoomGroup';
    group.visible = false;
    // Bake face shading so this static room doesn't need new light or PBR shader variants.
    shadeFaces(this.cube);
    group.add(this.bed, this.desk, this.fan, this.door);
    this.camera.position.set(0, 6.6, 10);
    this.camera.lookAt(0, 0.95, 0);
    this.buildShell();
    this.buildFurniture();
    scene.add(group);

    this.panel.style.cssText = 'position:absolute;inset:0;display:flex;align-items:flex-end;justify-content:center;gap:10px;padding:12px;touch-action:none';
    const leave = document.createElement('button');
    leave.textContent = 'Keluar ke Halaman';
    this.sleepButton.textContent = 'Tidur (Lanjut ke Pagi)';
    for (const button of [this.sleepButton, leave]) {
      button.className = 'btn-secondary';
      button.style.cssText = 'width:auto;min-height:44px;font-size:14px';
      this.panel.append(button);
    }
    const signal = this.input.signal;
    leave.addEventListener('click', exit, { signal });
    this.sleepButton.addEventListener('click', sleep, { signal });
    this.panel.addEventListener('click', this.onClick, { signal });
  }

  private material(color: number): THREE.MeshBasicMaterial {
    let material = this.materials.get(color);
    if (!material) {
      material = new THREE.MeshBasicMaterial({ color, vertexColors: true, fog: false, toneMapped: false });
      this.materials.set(color, material);
    }
    return material;
  }

  private box(parent: THREE.Group, color: number, w: number, h: number, d: number, x: number, y: number, z: number) {
    const mesh = new THREE.Mesh(this.cube, this.material(color));
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  private buildShell(): void {
    const room = this.ownerRoomGroup;
    const trim = 0x935632;
    this.box(room, 0xb19479, 6.2, 0.16, 5.1, 0, -0.1, 0);
    const tile = new THREE.Matrix4();
    const tiles = new THREE.InstancedMesh(this.cube, this.material(0xeee0ca), 120);
    tile.makeScale(0.49, 0.04, 0.49);
    for (let i = 0; i < 120; i++) {
      tile.setPosition((i % 12) * 0.5 - 2.75, -0.02, Math.floor(i / 12) * 0.5 - 2.25);
      tiles.setMatrixAt(i, tile);
    }
    room.add(tiles);
    this.box(room, 0xffe6bb, 6.2, 3, 0.12, 0, 1.5, -2.55);
    for (const side of [-1, 1]) {
      this.box(room, 0xffe6bb, 0.12, 3, 5, side * 3.05, 1.5, 0);
      this.box(room, trim, 0.14, 0.1, 5, side * 3.05, 3, 0);
      this.box(room, trim, 0.1, 0.18, 5, side * 2.96, 0.09, 0);
    }
    this.box(room, trim, 6.2, 0.1, 0.16, 0, 3, -2.55);
    this.box(room, trim, 6, 0.18, 0.1, 0, 0.09, -2.45);
    this.box(room, trim, 2.1, 1.5, 0.1, -0.65, 1.82, -2.42);
    this.box(room, 0xa4d9de, 1.96, 1.36, 0.06, -0.65, 1.82, -2.34);
    this.box(room, 0xfff3df, 0.06, 1.38, 0.07, -0.65, 1.82, -2.29);
    this.box(room, 0xfff3df, 2, 0.06, 0.07, -0.65, 1.82, -2.29);
    for (const x of [-1.7, 0.4]) this.box(room, 0xad5744, 0.31, 1.66, 0.16, x, 1.8, -2.19);
    this.door.position.set(1.95, 0, -2.32);
    this.box(this.door, trim, 1.24, 2.38, 0.16, 0, 1.19, 0);
    this.box(this.door, 0x486f67, 1.04, 2.24, 0.07, 0, 1.12, 0.11);
    for (const y of [0.55, 1.65]) this.box(this.door, 0x639087, 0.8, 0.83, 0.04, 0, y, 0.16);
    this.box(this.door, 0xf7be5f, 0.12, 0.12, 0.14, -0.37, 1.05, 0.22);
  }

  private buildFurniture(): void {
    const wood = 0x975c38;
    this.bed.position.set(-2, 0, 0.35);
    this.box(this.bed, wood, 1.52, 0.18, 2.4, 0, 0.1, 0);
    this.box(this.bed, wood, 1.52, 0.7, 0.09, 0, 0.35, -1.18);
    this.box(this.bed, 0xffedd7, 1.46, 0.16, 2.26, 0, 0.27, 0);
    this.box(this.bed, 0xfffaf1, 1.06, 0.13, 0.46, 0, 0.42, -0.77);
    this.box(this.bed, 0xc66751, 1.5, 0.09, 1.54, 0, 0.37, 0.37);
    this.box(this.bed, 0xf6b892, 1.51, 0.1, 0.18, 0, 0.4, -0.31);
    this.desk.position.set(-0.55, 0, -1.71);
    this.box(this.desk, 0xbc7945, 1.5, 0.1, 0.78, 0, 0.8, 0);
    for (const x of [-0.63, 0.63]) {
      for (const z of [-0.29, 0.29]) this.box(this.desk, wood, 0.1, 0.75, 0.1, x, 0.375, z);
    }
    this.box(this.desk, 0x446b62, 0.4, 0.06, 0.3, -0.3, 0.88, 0.08);
    this.fan.position.set(2.25, 0, 0.68);
    this.box(this.fan, 0x446b62, 0.58, 0.09, 0.48, 0, 0.05, 0);
    this.box(this.fan, 0x74998b, 0.08, 1.08, 0.08, 0, 0.62, 0);
    const rimGeometry = new THREE.TorusGeometry(0.43, 0.035, 6, 32);
    shadeFaces(rimGeometry);
    const rim = new THREE.Mesh(rimGeometry, this.material(0x446b62));
    rim.position.set(0, 1.24, 0.08);
    this.fan.add(rim);
    for (let i = 0; i < 3; i++) {
      const angle = i * Math.PI * 2 / 3;
      this.box(this.fan, 0x9bc9b5, 0.17, 0.35, 0.05,
        -Math.sin(angle) * 0.21, 1.24 + Math.cos(angle) * 0.21, 0.08).rotation.z = angle;
    }
    this.box(this.fan, 0xffde90, 0.14, 0.14, 0.14, 0, 1.24, 0.14);
  }

  refreshFurniture(items: OwnerRoomState['equippedItems']): void {
    this.bed.visible = items.bed === 'thin-bed';
    this.desk.visible = items.desk === 'wooden-desk';
    this.fan.visible = items.cooling === 'basic-fan';
    this.sleepButton.hidden = !this.bed.visible;
    this.needsRender = true;
  }

  get active(): boolean { return this.ownerRoomGroup.visible; }

  enter(items: OwnerRoomState['equippedItems']): void {
    if (this.active) return;
    this.refreshFurniture(items);
    for (const child of this.scene.children) {
      if (!child.visible) continue;
      this.hidden.push(child);
      child.visible = false;
    }
    this.previousBackground = this.scene.background;
    this.scene.background = this.background;
    this.ownerRoomGroup.visible = true;
    this.previousZ = this.container.style.zIndex;
    this.container.style.zIndex = '55';
    this.container.append(this.panel);
  }

  leave(): void {
    if (!this.active) return;
    this.panel.remove();
    this.container.style.zIndex = this.previousZ;
    this.ownerRoomGroup.visible = false;
    this.scene.background = this.previousBackground;
    for (const child of this.hidden) child.visible = true;
    this.hidden.length = 0;
  }

  render(renderer: THREE.WebGLRenderer, aspect: number, force = false): void {
    if (!this.active || (!this.needsRender && !force)) return;
    this.needsRender = false;
    const height = Math.max(3.55, 3.5 / aspect);
    this.camera.top = height;
    this.camera.bottom = -height;
    this.camera.right = height * aspect;
    this.camera.left = -this.camera.right;
    this.camera.updateProjectionMatrix();
    renderer.render(this.scene, this.camera);
  }

  private onClick = (event: MouseEvent): void => {
    if (event.target !== this.panel) return;
    const tap = toStagePoint(event.clientX, event.clientY,
      document.body.classList.contains('auto-landscape-rotated'), window.innerWidth, window.innerHeight);
    this.point.set(2 * tap.x / tap.w - 1, 1 - 2 * tap.y / tap.h);
    this.ray.setFromCamera(this.point, this.camera);
    this.hits.length = 0;
    this.ray.intersectObjects(this.targets, true, this.hits);
    const parent = this.hits[0]?.object.parent;
    if (parent === this.door) this.exit();
    if (parent === this.bed && this.bed.visible) this.sleep();
  };

  dispose(): void {
    this.leave();
    this.input.abort();
    this.ownerRoomGroup.removeFromParent();
    this.ownerRoomGroup.traverse(child => {
      if (child instanceof THREE.InstancedMesh) child.dispose();
      if (child instanceof THREE.Mesh && child.geometry !== this.cube) child.geometry.dispose();
    });
    this.cube.dispose();
    for (const material of this.materials.values()) material.dispose();
  }
}
