import * as THREE from 'three';

/**
 * Decal bayangan kontak lembut (ambient-occlusion palsu) di bawah bangunan & properti besar.
 * Shadow map real-time dimatikan di HP, jadi tanpa decal ini bangunan terlihat melayang.
 *
 * Semua decal berbagi 1 tekstur radial + 1 material + 1 geometri (shared) sehingga
 * menambah beberapa bangunan hanya menambah draw call kecil, bukan memori/tekstur baru.
 */

export interface ContactShadowFootprint {
  /** Titik tengah footprint pada bidang XZ, dalam koordinat lokal parent. */
  centerX: number;
  centerZ: number;
  /** Setengah lebar (X) & setengah kedalaman (Z) footprint objek. */
  halfWidth: number;
  halfDepth: number;
}

/** Lebar tepi bayangan yang memudar di luar footprint (meter). */
const SHADOW_MARGIN = 0.55;
/** Sedikit di atas tanah: di atas rumput (y=0) & paving halaman (0.012–0.014), di bawah trotoar (0.12). */
const SHADOW_Y = 0.03;
/** Opasitas total — cukup gelap untuk menumpu bangunan, tidak sampai jadi noda hitam. */
const SHADOW_OPACITY = 0.42;

let sharedGeo: THREE.PlaneGeometry | null = null;
let sharedMat: THREE.MeshBasicMaterial | null = null;

/** Ukuran & posisi plane decal dari footprint objek: footprint ditambah tepi pudar. */
export function decalPlaneBounds(footprint: ContactShadowFootprint): ContactShadowFootprint {
  return {
    centerX: footprint.centerX,
    centerZ: footprint.centerZ,
    halfWidth: footprint.halfWidth + SHADOW_MARGIN,
    halfDepth: footprint.halfDepth + SHADOW_MARGIN,
  };
}

function ensureShared(): void {
  if (!sharedGeo) {
    sharedGeo = new THREE.PlaneGeometry(2, 2);
    sharedGeo.rotateX(-Math.PI / 2);
    sharedGeo.userData.shared = true;
  }
  if (!sharedMat) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.9)');
      grad.addColorStop(0.78, 'rgba(15, 23, 42, 0.86)');
      grad.addColorStop(0.93, 'rgba(15, 23, 42, 0.45)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.userData.shared = true;
    sharedMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: SHADOW_OPACITY,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    sharedMat.userData.shared = true;
  }
}

/**
 * Pasang satu decal bayangan kontak pada `parent`, mengikuti footprint objek.
 * `parent` sebaiknya grup bangunan (ikut tersembunyi/muncul bersama bangunannya)
 * dan berkoordinat lokal sama dengan footprint yang diberikan.
 */
export function addContactShadowDecal(
  parent: THREE.Object3D,
  footprint: ContactShadowFootprint
): THREE.Mesh | null {
  ensureShared();
  if (!sharedGeo || !sharedMat) return null;
  const bounds = decalPlaneBounds(footprint);
  const mesh = new THREE.Mesh(sharedGeo, sharedMat);
  mesh.name = '__buildingContactShadow';
  mesh.position.set(bounds.centerX, SHADOW_Y, bounds.centerZ);
  mesh.scale.set(bounds.halfWidth, 1, bounds.halfDepth);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 0;
  parent.add(mesh);
  return mesh;
}

/**
 * Bayangan kontak bulat lembut untuk objek kecil (pohon, pot, bangku, properti halaman)
 * supaya tidak terlihat melayang saat bayangan real-time tidak menutup area itu.
 * Memakai tekstur & material bersama yang sama dengan decal bangunan (tanpa tekstur baru).
 */
export function addPropContactShadow(
  parent: THREE.Object3D,
  x: number,
  z: number,
  radius: number
): THREE.Mesh | null {
  ensureShared();
  if (!sharedGeo || !sharedMat) return null;
  const mesh = new THREE.Mesh(sharedGeo, sharedMat);
  mesh.name = '__propContactShadow';
  mesh.position.set(x, SHADOW_Y, z);
  mesh.scale.set(radius, 1, radius);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 0;
  parent.add(mesh);
  return mesh;
}

/** Satu batch decal di permukaan yang sama, memakai atlas bayangan yang sudah ada. */
export function addPropShadowBatch(
  parent: THREE.Object3D, points: readonly (readonly [number, number])[], y: number, radius: number
): void {
  if (!points.length || typeof document === 'undefined') return;
  ensureShared();
  if (!sharedGeo || !sharedMat) return;
  const shadows = new THREE.InstancedMesh(sharedGeo, sharedMat, points.length);
  shadows.name = '__propContactShadow';
  const matrix = new THREE.Matrix4().makeScale(radius, 1, radius);
  points.forEach(([x, z], i) => shadows.setMatrixAt(i, matrix.setPosition(x, y, z)));
  parent.add(shadows);
}

/** Bersihkan geometri, material, dan tekstur decal bayangan kontak saat teardown dunia. */
export function disposeContactShadowResources(): void {
  if (sharedMat) {
    sharedMat.map?.dispose();
    sharedMat.dispose();
    sharedMat = null;
  }
  if (sharedGeo) {
    sharedGeo.dispose();
    sharedGeo = null;
  }
}
