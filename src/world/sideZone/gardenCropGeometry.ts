// Primitif geometri prosedural tanaman Kebun KosKita (daun, batang, buah) yang
// dibangun sekali di awal, digabung (merged) agar 1 bedeng cukup 1 mesh per tahap,
// dan dipakai bersama oleh keempat bedeng supaya hemat draw call & memori GPU.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type GardenCropVisualStage = 'seedling' | 'growing' | 'ready';

export type GardenCropGeometrySet = Readonly<Record<GardenCropVisualStage, THREE.BufferGeometry>>;

export interface CropTemplates {
  readonly broadLeaf: THREE.BufferGeometry;
  readonly lanceLeaf: THREE.BufferGeometry;
  readonly smallLeaf: THREE.BufferGeometry;
  readonly bladeLeaf: THREE.BufferGeometry;
  readonly featherLeaf: THREE.BufferGeometry;
  readonly unitCylinder: THREE.BufferGeometry;
  readonly unitTaper: THREE.BufferGeometry;
  readonly unitCone: THREE.BufferGeometry;
  readonly unitSphere: THREE.BufferGeometry;
  readonly tinySphere: THREE.BufferGeometry;
  readonly unitBox: THREE.BufferGeometry;
}

const LEAF_MIN_BASE_WIDTH = 0.06;

/**
 * Template daun melengkung: panjang 1 searah +Y, lebar maksimum 1 searah X,
 * melengkung ke +Z (droop) dengan lipatan tulang daun di tengah.
 */
function createLeafTemplate(
  segments: number,
  bend: number,
  crease: number,
  widthPow: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const rows: number[][] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const bell = Math.sin(Math.PI * Math.pow(t, widthPow));
    const profile = Math.max(LEAF_MIN_BASE_WIDTH * (1 - t), Math.min(1, bell));
    const halfWidth = profile * 0.5;
    const z = bend * t * t;
    const creaseZ = z + crease * profile;
    // [leftX, leftY, leftZ, centerX, centerY, centerZ, rightX, rightY, rightZ]
    rows.push([-halfWidth, t, z, 0, t, creaseZ, halfWidth, t, z]);
  }

  const pushVertex = (row: number[], offset: number): void => {
    positions.push(row[offset], row[offset + 1], row[offset + 2]);
  };

  for (let i = 0; i < segments; i++) {
    const r0 = rows[i];
    const r1 = rows[i + 1];
    // Sisi kiri
    pushVertex(r0, 0);
    pushVertex(r0, 3);
    pushVertex(r1, 0);
    pushVertex(r0, 3);
    pushVertex(r1, 3);
    pushVertex(r1, 0);
    // Sisi kanan
    pushVertex(r0, 3);
    pushVertex(r0, 6);
    pushVertex(r1, 3);
    pushVertex(r0, 6);
    pushVertex(r1, 6);
    pushVertex(r1, 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Normalisasi template: non-indexed, hanya atribut position + normal. */
function prepareTemplate(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = geometry.index ? geometry.toNonIndexed() : geometry;
  if (out !== geometry) geometry.dispose();
  out.deleteAttribute('uv');
  out.deleteAttribute('uv1');
  out.deleteAttribute('uv2');
  out.deleteAttribute('uv3');
  out.deleteAttribute('tangent');
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  return out;
}

export function createCropTemplates(): CropTemplates {
  return {
    broadLeaf: prepareTemplate(createLeafTemplate(4, 0.34, 0.16, 1.3)),
    lanceLeaf: prepareTemplate(createLeafTemplate(4, 0.3, 0.12, 0.8)),
    smallLeaf: prepareTemplate(createLeafTemplate(3, 0.24, 0.08, 0.85)),
    bladeLeaf: prepareTemplate(createLeafTemplate(5, 0.62, 0.06, 0.95)),
    featherLeaf: prepareTemplate(createLeafTemplate(2, 0.18, 0.03, 0.7)),
    unitCylinder: prepareTemplate(new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, 0.5, 0)),
    unitTaper: prepareTemplate(new THREE.CylinderGeometry(0.55, 1, 1, 5).translate(0, 0.5, 0)),
    unitCone: prepareTemplate(new THREE.CylinderGeometry(0, 1, 1, 6).translate(0, 0.5, 0)),
    unitSphere: prepareTemplate(new THREE.SphereGeometry(1, 7, 5)),
    tinySphere: prepareTemplate(new THREE.SphereGeometry(1, 5, 4)),
    unitBox: prepareTemplate(new THREE.BoxGeometry(1, 1, 1)),
  };
}

export function disposeCropTemplates(templates: CropTemplates): void {
  templates.broadLeaf.dispose();
  templates.lanceLeaf.dispose();
  templates.smallLeaf.dispose();
  templates.bladeLeaf.dispose();
  templates.featherLeaf.dispose();
  templates.unitCylinder.dispose();
  templates.unitTaper.dispose();
  templates.unitCone.dispose();
  templates.unitSphere.dispose();
  templates.tinySphere.dispose();
  templates.unitBox.dispose();
}

/**
 * Penggabung potongan geometri berwarna (vertex color) menjadi satu BufferGeometry.
 * Transformasi memakai urutan YXZ: yaw (sumbu Y) lalu pitch (X) lalu roll (Z),
 * sehingga daun mudah diarahkan radial keluar dari pangkal batang.
 */
export class CropPartMerger {
  private readonly parts: THREE.BufferGeometry[] = [];
  private readonly position = new THREE.Vector3();
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly quaternion = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly color = new THREE.Color();

  public add(
    template: THREE.BufferGeometry,
    colorHex: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = 1,
    sz = 1
  ): void {
    const part = template.clone();
    this.position.set(x, y, z);
    this.euler.set(rx, ry, rz, 'YXZ');
    this.quaternion.setFromEuler(this.euler);
    this.scale.set(sx, sy, sz);
    this.matrix.compose(this.position, this.quaternion, this.scale);
    part.applyMatrix4(this.matrix);

    const count = part.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    this.color.setHex(colorHex);
    const r = this.color.r;
    const g = this.color.g;
    const b = this.color.b;
    for (let i = 0; i < count; i++) {
      const o = i * 3;
      colors[o] = r;
      colors[o + 1] = g;
      colors[o + 2] = b;
    }
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(part);
  }

  public build(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts, false);
    for (let i = 0; i < this.parts.length; i++) this.parts[i].dispose();
    this.parts.length = 0;
    if (merged) {
      merged.computeBoundingSphere();
      return merged;
    }
    return new THREE.BufferGeometry();
  }
}
