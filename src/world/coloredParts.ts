import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Bake the palette into the vertices once. All rooms share the same buffers.
export class ColoredParts {
  private pieces: THREE.BufferGeometry[] = [];

  add(shape: THREE.BufferGeometry, color: number, x: number, y: number, z: number) {
    const tint = new THREE.Color(color);
    const colors = new THREE.BufferAttribute(new Float32Array(shape.getAttribute('position').count * 3), 3);
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b);
    shape.setAttribute('color', colors);
    shape.translate(x, y, z);
    this.pieces.push(shape);
  }

  box(color: number, w: number, h: number, d: number, x: number, y: number, z: number) {
    this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z);
  }

  // Batas drawRange untuk detail opsional yang berbagi buffer dengan bagian tetap.
  get indexCount() {
    return this.pieces.reduce((count, part) => count + (part.index?.count ?? 0), 0);
  }

  finish() {
    const result = mergeGeometries(this.pieces);
    for (const piece of this.pieces) piece.dispose();
    if (!result) throw new Error('Incompatible colored geometry');
    return result;
  }
}
