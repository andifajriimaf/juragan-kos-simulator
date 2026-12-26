// Geometri prosedural ikan realistis (tanpa tekstur/DOM) untuk dipakai bersama oleh
// ikan tangkapan, koi kolam, & siluet ikan bawah air. Semua fungsi hanya dipanggil
// saat membangun mesh (bukan di render loop), jadi alokasi di sini aman.

import * as THREE from 'three';

export interface FishBodyStation {
  /** Posisi sepanjang badan: 0 = pangkal ekor, 1 = ujung moncong. */
  readonly t: number;
  /** Tinggi punggung (faktor dari setengah tinggi maksimum). */
  readonly top: number;
  /** Kedalaman perut (faktor dari setengah tinggi maksimum). */
  readonly bottom: number;
  /** Lebar setengah badan (faktor dari setengah lebar maksimum). */
  readonly width: number;
}

export interface FishBodySample {
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
}

/** Ambil profil badan terinterpolasi pada posisi t (0..1). */
export function sampleFishBody(stations: readonly FishBodyStation[], t: number): FishBodySample {
  const tt = t < 0 ? 0 : t > 1 ? 1 : t;
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i];
    const b = stations[i + 1];
    if (tt <= b.t) {
      const span = b.t - a.t;
      const f = span > 1e-6 ? (tt - a.t) / span : 0;
      return {
        top: a.top + (b.top - a.top) * f,
        bottom: a.bottom + (b.bottom - a.bottom) * f,
        width: a.width + (b.width - a.width) * f,
      };
    }
  }
  const last = stations[stations.length - 1];
  return { top: last.top, bottom: last.bottom, width: last.width };
}

/**
 * Badan ikan hasil loft elliptical ring sepanjang sumbu X (moncong +X, ekor -X).
 * Penampang melintang memakai tinggi punggung & kedalaman perut terpisah supaya
 * siluetnya organik, bukan bola/kerucut. UV: u = 0 ekor..1 moncong, v = keliling
 * dengan jahitan di punggung (v 0/1 = punggung, v 0.5 = perut).
 */
export function buildFishBodyGeometry(
  frontX: number,
  length: number,
  maxHeight: number,
  maxWidth: number,
  stations: readonly FishBodyStation[],
  radialSegments: number
): THREE.BufferGeometry {
  const rows = stations.length;
  const cols = radialSegments + 1;
  const capCount = 2;
  const vertexCount = rows * cols + capCount;
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);

  for (let i = 0; i < rows; i++) {
    const st = stations[i];
    const x = frontX - (1 - st.t) * length;
    const topH = st.top * maxHeight;
    const bottomH = st.bottom * maxHeight;
    const centerY = (topH - bottomH) * 0.5;
    const halfH = (topH + bottomH) * 0.5;
    const halfW = st.width * maxWidth;
    for (let j = 0; j < cols; j++) {
      const phi = (j / radialSegments) * Math.PI * 2;
      const idx = i * cols + j;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = centerY + Math.cos(phi) * halfH;
      positions[idx * 3 + 2] = Math.sin(phi) * halfW;
      uvs[idx * 2] = st.t;
      uvs[idx * 2 + 1] = j / radialSegments;
    }
  }

  const noseIdx = rows * cols;
  const tailIdx = noseIdx + 1;
  positions[noseIdx * 3] = frontX + 0.004;
  positions[noseIdx * 3 + 1] = 0;
  positions[noseIdx * 3 + 2] = 0;
  uvs[noseIdx * 2] = 1;
  uvs[noseIdx * 2 + 1] = 0.5;
  positions[tailIdx * 3] = frontX - length - 0.004;
  positions[tailIdx * 3 + 1] = 0;
  positions[tailIdx * 3 + 2] = 0;
  uvs[tailIdx * 2] = 0;
  uvs[tailIdx * 2 + 1] = 0.5;

  const indices: number[] = [];
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const lastRow = (rows - 1) * cols;
  for (let j = 0; j < radialSegments; j++) {
    indices.push(noseIdx, lastRow + j, lastRow + j + 1);
    indices.push(tailIdx, j + 1, j);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Sirip kipas datar di bidang XY: akar di (0,0), tepi luar mengikuti `outline`.
 * UV: u = 0 akar..1 tepi (untuk tekstur jari-jari sirip), v = urutan titik tepi.
 */
export function buildFanFinGeometry(
  outline: readonly (readonly [number, number])[]
): THREE.BufferGeometry {
  const n = outline.length;
  const positions = new Float32Array((n + 1) * 3);
  const uvs = new Float32Array((n + 1) * 2);
  uvs[0] = 0;
  uvs[1] = 0.5;
  for (let i = 0; i < n; i++) {
    const p = i + 1;
    positions[p * 3] = outline[i][0];
    positions[p * 3 + 1] = outline[i][1];
    positions[p * 3 + 2] = 0;
    uvs[p * 2] = 1;
    uvs[p * 2 + 1] = n > 1 ? i / (n - 1) : 0.5;
  }
  const indices: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    indices.push(0, i + 1, i + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Sirip pita (punggung/anal) di bidang XY dari titik pangkal ke titik ujung.
 * Kedua array harus sama panjang. UV: u = 0 pangkal..1 ujung, v = sepanjang sirip.
 */
export function buildRibbonFinGeometry(
  base: readonly (readonly [number, number])[],
  tip: readonly (readonly [number, number])[]
): THREE.BufferGeometry {
  const n = Math.min(base.length, tip.length);
  const positions = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  for (let i = 0; i < n; i++) {
    const v = n > 1 ? i / (n - 1) : 0.5;
    const bi = i * 2;
    const ti = bi + 1;
    positions[bi * 3] = base[i][0];
    positions[bi * 3 + 1] = base[i][1];
    positions[bi * 3 + 2] = 0;
    uvs[bi * 2] = 0;
    uvs[bi * 2 + 1] = v;
    positions[ti * 3] = tip[i][0];
    positions[ti * 3 + 1] = tip[i][1];
    positions[ti * 3 + 2] = 0;
    uvs[ti * 2] = 1;
    uvs[ti * 2 + 1] = v;
  }
  const indices: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const b0 = i * 2;
    const t0 = b0 + 1;
    const b1 = b0 + 2;
    const t1 = b0 + 3;
    indices.push(b0, t0, t1, b0, t1, b1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
