import * as THREE from 'three';
import { ColoredParts, cushion } from './coloredParts.ts';
import { makeCanvasTexture } from './kosUtils.ts';

const ivory = 0xfff1d5, teak = 0xaf683c, honey = 0xe1a567;
const sage = 0x79a392, pine = 0x315957, brass = 0xe7ac58, iron = 0x2c4247;

function finish(parts: ColoredParts, roughness = 0.66, metalness = 0) {
  const mesh = new THREE.Mesh(parts.finish(), new THREE.MeshStandardMaterial({
    vertexColors: true, roughness, metalness,
  }));
  mesh.receiveShadow = true;
  return mesh;
}

function toilet() {
  const ceramic = new ColoredParts();
  ceramic.add(new THREE.CylinderGeometry(0.16, 0.19, 0.24, 10), ivory, 0, 0.12, 0.06);
  ceramic.add(new THREE.CylinderGeometry(0.21, 0.15, 0.2, 12).scale(0.95, 1, 1.22), ivory, 0, 0.3, 0.09);
  ceramic.box(ivory, 0.42, 0.44, 0.19, 0, 0.56, -0.18);
  ceramic.box(ivory, 0.45, 0.045, 0.22, 0, 0.795, -0.18);
  ceramic.add(new THREE.TorusGeometry(0.165, 0.026, 5, 12).scale(0.95, 1.18, 1)
    .rotateX(Math.PI / 2), 0xfff9ed, 0, 0.415, 0.09);
  const fittings = new ColoredParts();
  fittings.add(new THREE.CylinderGeometry(0.032, 0.032, 0.025, 6), brass, 0, 0.825, -0.18);
  fittings.add(new THREE.CylinderGeometry(0.018, 0.014, 0.14, 6), brass, 0.32, 0.52, -0.18);
  fittings.box(pine, 0.12, 0.025, 0.04, 0.27, 0.49, -0.18);
  return new THREE.Group().add(finish(ceramic, 0.34), finish(fittings, 0.4, 0.32));
}

function shower() {
  const rail = new ColoredParts();
  rail.add(new THREE.CylinderGeometry(0.02, 0.02, 1.95, 6), brass, 0.32, 1.05, -0.32);
  rail.box(pine, 0.18, 0.06, 0.07, 0.25, 1.02, -0.3);
  rail.add(new THREE.CylinderGeometry(0.018, 0.018, 0.38, 6).rotateZ(Math.PI / 2), brass, 0.14, 1.98, -0.32);
  rail.add(new THREE.CylinderGeometry(0.15, 0.14, 0.035, 10), brass, -0.04, 1.94, -0.32);
  rail.add(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 8), iron, 0.05, 0.062, -0.05);
  rail.box(pine, 0.045, 1.88, 0.04, -0.42, 0.96, 0.41);
  rail.box(pine, 0.045, 0.04, 0.94, -0.42, 1.88, -0.05);
  const tray = new ColoredParts();
  tray.box(ivory, 0.95, 0.06, 0.95, 0.05, 0.03, -0.05);
  tray.box(teak, 0.31, 0.025, 0.13, 0.17, 1.18, -0.34);
  for (const [x, height, color] of [[0.08, 0.16, sage], [0.18, 0.13, 0xda8256]]) {
    tray.add(new THREE.CylinderGeometry(0.028, 0.03, height, 6), color, x, 1.192 + height / 2, -0.34);
    tray.box(ivory, 0.028, 0.025, 0.028, x, 1.2 + height, -0.34);
  }
  // Keep the glass out of the opaque batch so it sorts behind the brass trim.
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.85, 0.92), new THREE.MeshStandardMaterial({
    color: 0xb7e0da, transparent: true, opacity: 0.32, roughness: 0.12, depthWrite: false,
  }));
  glass.position.set(-0.42, 0.96, -0.05);
  return new THREE.Group().add(finish(rail, 0.4, 0.32), finish(tray), glass);
}

function vanity() {
  const cabinet = new ColoredParts();
  cabinet.box(teak, 0.46, 0.72, 0.68, 0, 0.36, 0);
  for (const side of [-1, 1]) {
    cabinet.box(sage, 0.018, 0.61, 0.294, 0.231, 0.37, side * 0.157);
    cabinet.box(brass, 0.025, 0.14, 0.018, 0.25, 0.42, side * 0.056);
  }
  cabinet.box(honey, 0.04, 0.74, 0.62, -0.26, 1.48, 0);
  cabinet.box(teak, 0.12, 0.032, 0.62, -0.2, 1.1, 0);
  cabinet.add(new THREE.CylinderGeometry(0.028, 0.032, 0.11, 6), sage, -0.1, 0.875, 0.22);
  cabinet.box(brass, 0.044, 0.02, 0.02, -0.09, 0.94, 0.22);
  cabinet.add(new THREE.CylinderGeometry(0.028, 0.024, 0.08, 6), honey, -0.1, 0.86, -0.22);

  const sink = new ColoredParts();
  sink.box(ivory, 0.5, 0.1, 0.72, 0.02, 0.77, 0);
  sink.add(new THREE.CylinderGeometry(0.18, 0.14, 0.04, 12).scale(0.85, 1, 1.25), 0xd9e5db, 0.05, 0.81, 0);
  sink.add(new THREE.CylinderGeometry(0.018, 0.02, 0.22, 6), brass, -0.14, 0.92, 0);
  sink.add(new THREE.CylinderGeometry(0.014, 0.014, 0.14, 6).rotateZ(Math.PI / 2.2), brass, -0.08, 1.02, 0);
  const mirror = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.65), new THREE.MeshStandardMaterial({
    color: 0xc4dfdc, metalness: 0.33, roughness: 0.15,
  }));
  mirror.position.set(-0.238, 1.48, 0);
  mirror.rotation.y = Math.PI / 2;
  return new THREE.Group().add(finish(cabinet), finish(sink, 0.32), mirror);
}

// A single small, unlit print for every monitor. No extra lights or render targets.
function islandPrint() {
  return makeCanvasTexture(192, 104, ctx => {
    const sky = ctx.createLinearGradient(0, 0, 0, 70);
    sky.addColorStop(0, '#77bfc5');
    sky.addColorStop(1, '#ffbe84');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 192, 70);
    ctx.fillStyle = '#fff2be';
    ctx.beginPath();
    ctx.arc(123, 47, 20, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#3a968c';
    ctx.fillRect(0, 70, 192, 34);
    ctx.fillStyle = '#ffd79a';
    for (let i = 0; i < 5; i++) ctx.fillRect(105 + i * 3, 71 + i * 6, 36 - i * 6, 2);
    ctx.fillStyle = '#184e4e';
    ctx.beginPath();
    ctx.moveTo(0, 50);
    ctx.lineTo(86, 88);
    ctx.lineTo(0, 96);
    ctx.fill();
    ctx.fillRect(35, 24, 5, 50);
    for (const angle of [-1.5, -0.8, -0.2, 0.55, 1.3]) {
      ctx.beginPath();
      ctx.ellipse(37 + Math.sin(angle) * 14, 27 + Math.cos(angle) * 7, 5, 19, -angle, 0, 2 * Math.PI);
      ctx.fill();
    }
  });
}

function premiumDesk() {
  const desk = new ColoredParts();
  desk.box(honey, 1.28, 0.06, 0.66, 0, 0.77, 0);
  desk.box(teak, 1.26, 0.042, 0.62, 0, 0.72, 0);
  for (const x of [-0.58, 0.58]) {
    for (const z of [-0.26, 0.26]) desk.box(teak, 0.06, 0.72, 0.06, x, 0.36, z);
    desk.box(pine, 0.045, 0.04, 0.54, x, 0.11, 0);
  }
  desk.box(pine, 0.76, 0.008, 0.32, -0.08, 0.804, 0.08);
  desk.box(ivory, 0.4, 0.022, 0.14, -0.14, 0.82, 0.1);
  for (const z of [0.071, 0.105, 0.139]) desk.box(sage, 0.36, 0.004, 0.018, -0.14, 0.832, z);
  desk.add(new THREE.SphereGeometry(1, 8, 4).scale(0.034, 0.023, 0.054), ivory, 0.18, 0.823, 0.1);
  desk.box(iron, 0.22, 0.02, 0.14, -0.08, 0.81, -0.15);
  desk.box(iron, 0.05, 0.22, 0.04, -0.08, 0.92, -0.16);
  desk.box(iron, 0.74, 0.42, 0.035, -0.08, 1.12, -0.14);
  desk.box(pine, 0.09, 0.15, 0.1, -0.52, 0.875, -0.14);
  desk.add(new THREE.CylinderGeometry(0.075, 0.09, 0.035, 8), brass, 0.46, 0.818, -0.12);
  desk.add(new THREE.CylinderGeometry(0.012, 0.014, 0.32, 6), brass, 0.46, 0.98, -0.12);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.13, 0.15, 10),
    new THREE.MeshStandardMaterial({ color: ivory, emissive: 0xffac4f, emissiveIntensity: 0.66 }));
  shade.position.set(0.46, 1.16, -0.12);
  const display = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.38),
    new THREE.MeshBasicMaterial({ map: islandPrint() }));
  display.position.set(-0.08, 1.12, -0.121);

  desk.add(new THREE.CylinderGeometry(0.03, 0.035, 0.38, 6), iron, -0.04, 0.24, 0.54);
  for (let i = 0; i < 5; i++) {
    const angle = i * 2 * Math.PI / 5;
    desk.add(new THREE.BoxGeometry(0.24, 0.03, 0.035).rotateY(-angle), iron,
      -0.04 + Math.cos(angle) * 0.12, 0.05, 0.54 + Math.sin(angle) * 0.12);
  }
  desk.add(cushion(0.46, 0.07, 0.44), pine, -0.04, 0.46, 0.54);
  desk.add(cushion(0.44, 0.07, 0.56).rotateX(Math.PI / 2), sage, -0.04, 0.78, 0.72);
  for (const x of [-0.27, 0.19]) desk.box(teak, 0.04, 0.18, 0.28, x, 0.58, 0.54);
  return new THREE.Group().add(finish(desk), display, shade);
}

/** One kit per world. Clones share GPU buffers but have independent placement and visibility. */
export class CozyRoomFixtures {
  private readonly models = { kloset: toilet(), shower: shower(), wastafel: vanity(), meja_bagus: premiumDesk() };

  create(id: keyof CozyRoomFixtures['models']): THREE.Group {
    return this.models[id].clone();
  }
}
