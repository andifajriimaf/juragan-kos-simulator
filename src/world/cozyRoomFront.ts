import { RoomFrontRows } from './roomFrontRows.ts';
import { ROOM_STATUS_LAMP_X_OFFSET, ROOM_STATUS_LAMP_Y_OFFSET, ROOM_STATUS_LAMP_Z } from './roomStatusIndicator.ts';
import * as THREE from 'three';
import { ColoredParts } from './coloredParts.ts';
import { makeCanvasTexture } from './kosUtils.ts';

const WINDOW_X = 1.275;
const WINDOW_Y = 1.71;
const CREAM = 0xffebc0;
const BRASS = 0xe6ae55;

function wallGeometry() {
  // Keep the original paintable wall material and the openings for the door and window.
  const p = new ColoredParts();
  p.box(0xffffff, 1.45, 3.2, 0.22, -1.275, 1.68, 0);
  p.box(0xffffff, 1.1, 1, 0.22, 0, 2.78, 0);
  p.box(0xffffff, 1.45, 1.04, 0.22, WINDOW_X, 0.6, 0);
  p.box(0xffffff, 1.45, 0.98, 0.22, WINDOW_X, 2.79, 0);
  for (const x of [0.69, 1.86]) p.box(0xffffff, 0.28, 1.18, 0.22, x, WINDOW_Y, 0);
  const geometry = p.finish();
  geometry.deleteAttribute('color');
  return geometry;
}

function facade(vip: boolean) {
  const p = new ColoredParts();
  const wood = vip ? 0x81492f : 0xb56a36;
  const green = vip ? 0x35523a : 0xb2bf80;
  const trim = vip ? BRASS : CREAM;
  const face = (color: number, w: number, h: number, x: number, y: number, z: number) =>
    p.add(new THREE.PlaneGeometry(w, h), color, x, y, z);

  for (const side of [-1, 1]) {
    face(green, 1.45, 0.78, side * 1.275, 0.52, 0.113);
    face(trim, 1.45, 0.045, side * 1.275, 0.93, 0.114);
    face(vip ? 0x263e2b : 0x96a46b, 1.45, 0.075, side * 1.275, 0.19, 0.115);
  }
  const paintedIndices = p.indexCount;
  for (const side of [-1, 1]) {
    p.box(wood, 0.075, 2.18, 0.27, side * 0.56, 1.23, 0);
    p.box(wood, 0.06, 1.22, 0.27, WINDOW_X + side * 0.46, WINDOW_Y, 0);
  }
  p.box(wood, 1.19, 0.075, 0.27, 0, 2.305, 0);
  p.box(wood, 1.05, 0.075, 0.33, WINDOW_X, 1.12, 0.025);
  p.box(wood, 0.98, 0.065, 0.27, WINDOW_X, 2.3, 0);
  p.box(wood, 0.88, 0.04, 0.055, WINDOW_X, 1.81, 0.045);
  // Vent slats, meter conduit and keypad use flat faces within the same draw.
  face(wood, 0.86, 0.24, 0, 2.91, 0.114);
  for (let i = -1; i <= 1; i++) face(0x59351e, 0.78, 0.035, 0, 2.91 + i * 0.06, 0.117);
  face(0xb59d81, 0.025, 1.43, -1.19, 2.43, 0.115);
  p.box(0xecd8b2, 0.255, 0.33, 0.11, -1.19, 1.66, 0.157);
  face(0x384745, 0.185, 0.085, -1.19, 1.723, 0.214);
  face(0x96ed70, 0.028, 0.021, -1.26, 1.638, 0.214);
  for (let i = 0; i < 9; i++) {
    face(0x806954, 0.027, 0.023, -1.205 + i % 3 * 0.038, 1.636 - Math.floor(i / 3) * 0.034, 0.214);
  }
  // Bake the fixed status bezel into the facade. Only the bulb and icon change.
  const statusZ = ROOM_STATUS_LAMP_Z + 3.5;
  p.box(0x8c5230, 0.24, 0.24, 0.05, ROOM_STATUS_LAMP_X_OFFSET, ROOM_STATUS_LAMP_Y_OFFSET, statusZ);
  face(0x54311e, 0.15, 0.15, ROOM_STATUS_LAMP_X_OFFSET, ROOM_STATUS_LAMP_Y_OFFSET, statusZ + 0.045);
  // Wall bracket and cap. The shade shares the existing dusk transition with the glass.
  p.box(0x603d2b, 0.09, 0.18, 0.06, 0.86, 2.83, 0.135);
  p.box(0x603d2b, 0.038, 0.04, 0.21, 0.86, 2.88, 0.25);
  p.box(0x67412b, 0.115, 0.07, 0.115, 0.86, 2.83, 0.34);
  const paintedEnd = p.indexCount;
  // Tirai setengah tinggi cukup satu bidang dan tetap mengikuti cutaway kamar.
  if (!vip) face(0xffe7be, 0.86, 0.55, WINDOW_X, 1.46, 0.084);
  const geometry = p.finish();
  geometry.setDrawRange(0, paintedEnd);
  return { geometry, paintedIndices, paintedEnd };
}

function door(vip: boolean) {
  const p = new ColoredParts();
  const frame = vip ? 0x713b24 : 0xc4783c;
  const panel = vip ? 0x602f1d : 0xb56632;
  p.box(frame, 1.04, 2.12, 0.09, 0.52, 1.06, 0);
  for (const side of [-1, 1]) {
    for (const y of [0.57, 1.55]) {
      p.add(new THREE.PlaneGeometry(0.82, 0.88).rotateY(side < 0 ? Math.PI : 0),
        0x6e3922, 0.52, y, side * 0.047);
      p.add(new THREE.PlaneGeometry(0.79, 0.84).rotateY(side < 0 ? Math.PI : 0),
        panel, 0.52, y - 0.006, side * 0.049);
    }
    if (vip) {
      p.box(0x9b652d, 0.055, 0.64, 0.025, 0.91, 1.08, side * 0.058);
      p.box(BRASS, 0.044, 0.55, 0.048, 0.91, 1.08, side * 0.09);
      continue;
    }
    p.box(0xb77b38, 0.065, 0.205, 0.025, 0.912, 1, side * 0.058);
    p.box(BRASS, 0.156, 0.032, 0.048, 0.86, 1.03, side * 0.09);
  }
  return p.finish().translate(-0.52, -1.06, 0);
}

function sandals(vip: boolean) {
  const p = new ColoredParts();
  for (const side of [-1, 1]) {
    const x = side * 0.071;
    p.add(new THREE.CylinderGeometry(1, 1, 0.023, 8).scale(0.056, 1, 0.122),
      vip ? 0xd57952 : 0x76b5a1, x, 0.012, 0);
    for (const sign of [-1, 1]) {
      p.add(new THREE.BoxGeometry(0.016, 0.018, 0.086).rotateY(sign * 0.57),
        CREAM, x - sign * 0.022, 0.033, 0.02);
    }
  }
  return p.finish();
}

function windowMaterial(vip: boolean) {
  // One two-sided pane with the tied curtains and bars painted into its alpha texture.
  const map = makeCanvasTexture(128, 160, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(77,111,123,0.65)';
    ctx.fillRect(0, 0, w, h);
    const folds = vip
      ? [[39, '#bd9471'], [31, '#ffe4ba'], [14, '#efd0a2']] as const
      : [[32, '#7895a2'], [25, '#9bb8c1'], [12, '#8baab6']] as const;
    for (const side of [1, -1]) {
      ctx.save();
      if (side < 0) { ctx.translate(w, 0); ctx.scale(-1, 1); }
      for (const [width, color] of folds) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(width, 0);
        ctx.lineTo(width * 0.49, 98);
        ctx.lineTo(width * 0.9, h);
        ctx.lineTo(0, h);
        ctx.fill();
      }
      ctx.fillStyle = vip ? '#cd9242' : '#bdd4d5';
      ctx.fillRect(0, 94, 19, 7);
      ctx.restore();
    }
    ctx.fillStyle = '#674536';
    for (const x of vip ? [64] : [32, 64, 96]) ctx.fillRect(x - 2, 0, 4, h);
  });
  const mat = new THREE.MeshStandardMaterial({
    map, transparent: true, side: THREE.DoubleSide, emissive: 0xf6a44a, emissiveIntensity: 0,
  });
  mat.forceSinglePass = true;
  return mat;
}

function numberPlate(roomNum: number) {
  const map = makeCanvasTexture(128, 48, (ctx, w, h) => {
    ctx.fillStyle = '#734226';
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 11);
    ctx.fill();
    ctx.fillStyle = '#e3b574';
    for (const x of [10, w - 10]) ctx.fillRect(x - 2, 22, 4, 4);
    ctx.font = 'bold 39px sans-serif';
    ctx.fillStyle = '#fff0c4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(roomNum).padStart(2, '0'), w / 2, h / 2 + 2, 94);
  });
  return new THREE.MeshBasicMaterial({ map, alphaTest: 0.5 });
}

// Owned by one KosWorld. Shared buffers are disposed with the scene.
export class CozyRoomFront {
  readonly rows = new RoomFrontRows();
  private readonly wall = wallGeometry();
  private readonly paintedUV = this.wall.getAttribute('uv').array.slice();
  private readonly paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.87 });
  private readonly plate = new THREE.PlaneGeometry(0.56, 0.21);
  private readonly glass = new THREE.PlaneGeometry(0.9, 1.18);
  private readonly shade = new THREE.CylinderGeometry(0.066, 0.124, 0.17, 8);
  private readonly linen = new THREE.MeshStandardMaterial({ color: 0xffe6ae, emissive: 0xffb23c, emissiveIntensity: 0 });
  private readonly variants = new Map<boolean, ReturnType<typeof makeVariant>>();

  // Berlaku juga untuk instance kamar yang dipotong kamera, tanpa membuat mesh tambahan.
  syncPaint(painted: boolean) {
    const trim = this.variants.get(false)?.trim;
    if (!trim) return;
    const { geometry, paintedIndices, paintedEnd } = trim;
    const total = geometry.index?.count ?? paintedEnd;
    if ((geometry.drawRange.start === 0) === painted) return;
    // Satu pola plester menerus pada seluruh bidang kamar, bukan satu per potongan kusen.
    const uv = this.wall.getAttribute('uv');
    const pos = this.wall.getAttribute('position');
    if (painted) {
      uv.array.set(this.paintedUV);
    } else {
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, (pos.getX(i) + 2) / 8, (pos.getY(i) - 0.08) / 3.2);
      }
    }
    uv.needsUpdate = true;
    geometry.setDrawRange(painted ? 0 : paintedIndices, painted ? paintedEnd : total - paintedIndices);
  }

  build(vip: boolean, roomNum: number, wallMaterial: THREE.Material, glow: THREE.MeshStandardMaterial[]) {
    let kit = this.variants.get(vip);
    if (!kit) {
      kit = makeVariant(vip);
      if (this.variants.size === 0) glow.push(this.linen);
      glow.push(kit.pane);
      this.variants.set(vip, kit);
    }
    const front = new THREE.Group();
    const wall = new THREE.Mesh(this.wall, wallMaterial);
    wall.castShadow = wall.receiveShadow = true;
    const window = new THREE.Mesh(this.glass, kit.pane);
    window.position.set(WINDOW_X, WINDOW_Y, 0);
    const lamp = new THREE.Mesh(this.shade, this.linen);
    lamp.position.set(0.86, 2.716, 0.34);
    const plaque = new THREE.Mesh(this.plate, numberPlate(roomNum));
    plaque.position.set(0, 2.54, 0.12);
    const fixed = [wall, new THREE.Mesh(kit.trim.geometry, this.paint), window, lamp];
    front.add(...fixed, plaque);
    const panel = new THREE.Mesh(kit.panel, this.paint);
    panel.position.set(0.52, 1.06, 0);
    panel.castShadow = panel.receiveShadow = true;
    return { front, fixed, panel, slippers: new THREE.Mesh(kit.slippers, this.paint) };
  }
}

function makeVariant(vip: boolean) {
  return { pane: windowMaterial(vip), trim: facade(vip), panel: door(vip), slippers: sandals(vip) };
}
