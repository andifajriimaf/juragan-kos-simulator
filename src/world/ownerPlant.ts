import * as THREE from 'three';
import type { OwnerRoomMaterials } from './ownerRoomKit';

// Satu mesh per pot supaya tetap bisa dipilih dan digeser sendiri di editor.
export function buildOwnerPlant(m: OwnerRoomMaterials): THREE.Group {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const sides = 12;
  const clay = m.terracotta.color;
  const trim = m.linenBeige.color;
  const soil = m.soil.color;

  function ring(radius: number, y: number, color: THREE.Color) {
    const start = positions.length / 3;
    for (let i = 0; i < sides; i++) {
      const angle = i * Math.PI * 2 / sides;
      positions.push(radius * Math.sin(angle), y, radius * Math.cos(angle));
      colors.push(color.r, color.g, color.b);
      if (start === 0) continue;
      const a = start + i, b = start + (i + 1) % sides;
      indices.push(a - sides, b - sides, a, a, b - sides, b);
    }
  }

  ring(.16, 0, clay);
  ring(.19, .23, clay);
  ring(.193, .245, trim);
  ring(.197, .27, trim);
  ring(.2, .285, clay);
  ring(.225, .35, clay);
  ring(.219, .38, clay);
  ring(.18, .38, clay);
  ring(.175, .36, soil);
  const top = positions.length / 3 - sides;
  for (let i = 1; i < sides - 1; i++) {
    indices.push(0, i + 1, i, top, top + i, top + i + 1);
  }

  // Tiap penampang daun punya dua tepi dan satu tulang tengah yang melengkung.
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3 + .3;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const height = .46 + (i % 3) * .14;
    const reach = .33 - (i % 3) * .075;
    for (let j = 0; j <= 5; j++) {
      const t = j / 5;
      const width = .008 + .092 * Math.sin(Math.PI * t);
      const radius = .025 + reach * t * t;
      const y = .35 + height * (1.55 * t - .55 * t * t);
      const start = positions.length / 3;
      for (const side of [-1, 0, 1]) {
        const offset = width * side;
        positions.push(sin * radius + cos * offset, y - Math.abs(offset) * .36, cos * radius - sin * offset);
        const color = side === 0 || i % 2 === 0 ? m.leaf.color : m.leafDark.color;
        const shade = .65 + t * .65 + (side === 0 ? .25 : 0);
        colors.push(color.r * shade, color.g * shade, color.b * shade);
      }
      if (j > 0) for (const a of [start, start + 1]) {
        indices.push(a - 3, a - 2, a, a, a - 2, a + 1);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // Hindari bayangan diagonal dari triangulasi tutup bawah pada sisi pot.
  const normals = geometry.getAttribute('normal');
  for (let i = 0; i < sides; i++) {
    const angle = i * Math.PI * 2 / sides;
    normals.setXYZ(i, Math.sin(angle), 0, Math.cos(angle));
    normals.setXYZ(top + i, 0, 1, 0);
  }
  const plant = new THREE.Mesh(geometry, m.pottedPlant);
  plant.castShadow = plant.receiveShadow = true;
  return new THREE.Group().add(plant);
}
