import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeCanvasTexture } from './kosUtils.ts';
import { RoomFrontRows } from './roomFrontRows.ts';

function wovenMat() {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#e8bd7d';
    ctx.fillRect(0, 0, w, h);
    // Anyaman pandan dan pita terakota di kedua ujung tikar.
    for (let y = 0; y < h; y += 4) {
      for (let x = 0; x < w; x += 8) {
        ctx.fillStyle = '#f5d39c';
        ctx.fillRect(x + y % 8, y, 4, 3);
        ctx.fillStyle = '#c78e50';
        ctx.fillRect(x + y % 8, y + 3, 4, 1);
      }
    }
    ctx.strokeStyle = '#a26340';
    ctx.lineWidth = 5;
    ctx.strokeRect(2.5, 2.5, w - 5, h - 5);
    for (const y of [9, 108]) {
      ctx.fillStyle = '#ad5e3e';
      ctx.fillRect(5, y, w - 10, 11);
      ctx.fillStyle = '#466953';
      ctx.fillRect(5, y + 2, w - 10, 7);
      ctx.fillStyle = '#ffdf9b';
      for (let x = 10; x < w - 6; x += 12) {
        ctx.beginPath();
        ctx.moveTo(x - 4, y + 5.5);
        ctx.lineTo(x, y + 2);
        ctx.lineTo(x + 4, y + 5.5);
        ctx.lineTo(x, y + 9);
        ctx.fill();
      }
    }
  });
}

// One atlas, with padding around the clock face and the calendar header.
const ATLAS_WIDTH = 128;
const ATLAS_HEIGHT = 256;
const CALENDAR = { x: 19, y: 132, width: 90, height: 120 };

function wallAtlas() {
  return makeCanvasTexture(ATLAS_WIDTH, ATLAS_HEIGHT, ctx => {
    const circle = (x: number, y: number, radius: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 2 * Math.PI);
      ctx.fill();
    };
    circle(64, 64, 61, '#80462e');
    circle(64, 64, 55, '#e3ac5b');
    circle(64, 64, 51, '#fff2cf');
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      circle(64 + 43 * Math.sin(angle), 64 - 43 * Math.cos(angle), i % 3 ? 2 : 4, '#35574b');
    }
    ctx.strokeStyle = '#27493c';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(64, 31);
    ctx.lineTo(64, 64);
    ctx.lineTo(86, 71);
    ctx.stroke();
    circle(64, 64, 5, '#bf6b39');

    ctx.translate(CALENDAR.x, CALENDAR.y);
    ctx.fillStyle = '#fff5da';
    ctx.fillRect(0, 0, CALENDAR.width, CALENDAR.height);
    ctx.fillStyle = '#b34f32';
    ctx.fillRect(0, 0, CALENDAR.width, 34);
    ctx.fillStyle = '#fff6dd';
    ctx.font = 'bold 21px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('2026', 45, 25);
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 7; c++) {
        if (r * 7 + c >= 31) break;
        ctx.fillStyle = c === 0 ? '#b34f32' : '#436556';
        ctx.fillRect(7 + c * 11.5, 44 + r * 15, 7, 8);
      }
    }
  });
}

function wallGeometry() {
  const clock = new THREE.PlaneGeometry(0.46, 0.46).translate(1.32, 2.35, 0);
  const calendar = new THREE.PlaneGeometry(0.24, 0.32).translate(1.44, 1.62, 0);
  const face = clock.attributes.uv;
  const page = calendar.attributes.uv;
  for (let i = 0; i < face.count; i++) {
    face.setY(i, 0.5 + face.getY(i) * 0.5);
    page.setXY(i, (CALENDAR.x + page.getX(i) * CALENDAR.width) / ATLAS_WIDTH,
      1 - (CALENDAR.y + (1 - page.getY(i)) * CALENDAR.height) / ATLAS_HEIGHT);
  }
  const geometry = mergeGeometries([clock, calendar]);
  clock.dispose();
  calendar.dispose();
  return geometry;
}

function sunlightGeometry() {
  const strips = [];
  for (let i = 0; i < 3; i++) {
    strips.push(new THREE.PlaneGeometry(0.32, 1.25)
      .rotateZ(-0.35).rotateX(-Math.PI / 2).translate(i * 0.32, i * 0.001, 0));
  }
  const geometry = mergeGeometries(strips);
  for (const strip of strips) strip.dispose();
  return geometry;
}

/** One set per world. The scene owns the shared resources through disposeObject3D. */
export class RoomAmbientDetails {
  readonly rows = new RoomFrontRows();
  private readonly mat = new THREE.Mesh(new THREE.PlaneGeometry(0.89, 2.14).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      map: wovenMat(), roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }));
  private readonly wall = new THREE.Mesh(wallGeometry(),
    new THREE.MeshBasicMaterial({ map: wallAtlas(), alphaTest: 0.45 }));
  private readonly sunlight = new THREE.Mesh(sunlightGeometry(), new THREE.MeshBasicMaterial({
    color: 0xfef08a, transparent: true, opacity: 0.24, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }));
  readonly sunShaftMats = [this.sunlight.material];

  constructor() {
    this.sunlight.material.userData.mutable = true;
  }

  mount(parent: THREE.Object3D, indoor: THREE.Group, cx: number, baseY: number, divZ: number): void {
    const mat = this.mat.clone();
    const wall = this.wall.clone();
    const sun = this.sunlight.clone();
    mat.position.set(cx + 0.16, baseY + 0.172, -5.47);
    wall.position.set(cx, baseY, divZ + 0.13);
    sun.position.set(cx + 0.48, baseY + 0.174, -4.65);
    indoor.add(mat, wall, sun);
    this.rows.mount(parent, indoor, [mat, wall, sun]);
  }
}
