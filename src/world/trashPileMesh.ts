// Model tumpukan sampah halaman: kantong kresek kusut yang diikat, kaleng minuman
// tergeletak, gelas kertas, sobekan kardus, & beberapa daun kering. Bentuknya
// dibuat sedikit tidak beraturan supaya terbaca sebagai tumpukan sampah, bukan
// bola abu-abu. Semua geometri & material dibuat sekali lalu dipakai bersama
// semua tumpukan (ditandai `userData.shared` agar tidak ikut di-dispose).

import * as THREE from 'three';

export interface TrashPileSharedAssets {
  readonly bagGeo: THREE.BufferGeometry;
  /** Tiga warna kresek (putih, biru bening, hijau tua) supaya tiap tumpukan beda. */
  readonly bagMats: readonly THREE.MeshStandardMaterial[];
  readonly knotGeo: THREE.SphereGeometry;
  readonly knotMat: THREE.MeshStandardMaterial;
  readonly canGeo: THREE.CylinderGeometry;
  readonly canMat: THREE.MeshStandardMaterial;
  readonly canBandGeo: THREE.CylinderGeometry;
  readonly canBandMat: THREE.MeshStandardMaterial;
  readonly canRimGeo: THREE.TorusGeometry;
  readonly canRimMat: THREE.MeshStandardMaterial;
  readonly cupGeo: THREE.CylinderGeometry;
  readonly cupMat: THREE.MeshStandardMaterial;
  readonly cupInsideGeo: THREE.CircleGeometry;
  readonly cupInsideMat: THREE.MeshStandardMaterial;
  readonly cartonGeo: THREE.BoxGeometry;
  readonly cartonFlapGeo: THREE.BoxGeometry;
  readonly cartonMat: THREE.MeshStandardMaterial;
  readonly leafGeo: THREE.IcosahedronGeometry;
  readonly leafMat: THREE.MeshStandardMaterial;
}

let sharedAssets: TrashPileSharedAssets | null = null;

/** Acak kecil deterministik dari posisi, supaya kusutan kantong tetap sama tiap build. */
function crumpleNoise(x: number, y: number, z: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/** Kantong plastik kusut: bola yang tiap simpulnya digeser halus ke dalam/keluar. */
function makeCrumpledBagGeometry(): THREE.BufferGeometry {
  // Segmen cukup banyak supaya kusutannya berfaset kecil (plastik kusut),
  // bukan segi-segi besar yang terbaca seperti batu/kertas remas.
  const geo = new THREE.SphereGeometry(0.2, 18, 13);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Noise dari posisi (bukan indeks) agar simpul di jahitan bola tetap menyatu.
    const k = 0.9 + crumpleNoise(Math.round(x * 40), Math.round(y * 40), Math.round(z * 40)) * 0.2;
    pos.setXYZ(i, x * k, y * k, z * k);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.userData.shared = true;
  return geo;
}

function makeSharedAssets(): TrashPileSharedAssets {
  // Kantong plastik: permukaan berfaset dengan kilap tipis supaya terbaca
  // sebagai kresek, bukan bola kertas.
  const bagMats = [0xe3e9f3, 0xc9dcee, 0x40614f].map((color) => {
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.36,
      metalness: 0.06,
      flatShading: true,
    });
    m.userData.shared = true;
    return m;
  });
  const knotMat = new THREE.MeshStandardMaterial({ color: 0xb9c2cf, roughness: 0.5, flatShading: true });
  knotMat.userData.shared = true;
  const canMat = new THREE.MeshStandardMaterial({ color: 0xd7dee6, roughness: 0.28, metalness: 0.82 });
  canMat.userData.shared = true;
  const canBandMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55, metalness: 0.15 });
  canBandMat.userData.shared = true;
  const canRimMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.75 });
  canRimMat.userData.shared = true;
  const cupMat = new THREE.MeshStandardMaterial({
    color: 0xf7f1e3,
    roughness: 0.86,
    side: THREE.DoubleSide,
  });
  cupMat.userData.shared = true;
  const cupInsideMat = new THREE.MeshStandardMaterial({ color: 0x9c8464, roughness: 0.95 });
  cupInsideMat.userData.shared = true;
  const cartonMat = new THREE.MeshStandardMaterial({ color: 0xb98a55, roughness: 0.94 });
  cartonMat.userData.shared = true;
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x6f5a2c, roughness: 0.9, flatShading: true });
  leafMat.userData.shared = true;

  const bagGeo = makeCrumpledBagGeometry();
  const knotGeo = new THREE.SphereGeometry(0.045, 8, 6);
  knotGeo.userData.shared = true;
  const canGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.135, 12);
  canGeo.userData.shared = true;
  const canBandGeo = new THREE.CylinderGeometry(0.057, 0.057, 0.05, 12);
  canBandGeo.userData.shared = true;
  const canRimGeo = new THREE.TorusGeometry(0.048, 0.008, 6, 12);
  canRimGeo.userData.shared = true;
  const cupGeo = new THREE.CylinderGeometry(0.062, 0.045, 0.115, 12, 1, true);
  cupGeo.userData.shared = true;
  const cupInsideGeo = new THREE.CircleGeometry(0.046, 12);
  cupInsideGeo.userData.shared = true;
  const cartonGeo = new THREE.BoxGeometry(0.26, 0.012, 0.17);
  cartonGeo.userData.shared = true;
  const cartonFlapGeo = new THREE.BoxGeometry(0.11, 0.01, 0.08);
  cartonFlapGeo.userData.shared = true;
  const leafGeo = new THREE.IcosahedronGeometry(0.05, 0);
  leafGeo.userData.shared = true;

  sharedAssets = {
    bagGeo,
    bagMats,
    knotGeo,
    knotMat,
    canGeo,
    canMat,
    canBandGeo,
    canBandMat,
    canRimGeo,
    canRimMat,
    cupGeo,
    cupMat,
    cupInsideGeo,
    cupInsideMat,
    cartonGeo,
    cartonFlapGeo,
    cartonMat,
    leafGeo,
    leafMat,
  };
  return sharedAssets;
}

/** Ambil aset bersama (dibuat sekali di seluruh sesi). */
export function getTrashPileAssets(): TrashPileSharedAssets {
  return sharedAssets ?? makeSharedAssets();
}

/**
 * Bangun satu tumpukan sampah kecil: kantong kresek kusut diikat di tengah,
 * kaleng & gelas tergeletak miring, sobekan kardus, plus daun kering.
 * `variant` hanya memutar & menggeser isinya supaya tiap tumpukan beda.
 */
export function buildTrashPileMesh(variant = 0): THREE.Group {
  const a = getTrashPileAssets();
  const group = new THREE.Group();
  group.name = 'trash-pile';
  group.rotation.y = (variant * 1.9) % (Math.PI * 2);

  // Kantong plastik utama: agak gepeng & melebar karena setengah kosong/terinjak.
  const bag = new THREE.Mesh(a.bagGeo, a.bagMats[variant % a.bagMats.length]);
  bag.name = 'trash-bag';
  bag.scale.set(1.08, 0.74, 0.98);
  bag.position.set(0, 0.142, 0);
  bag.rotation.set(0.05, variant * 0.8, -0.04);
  bag.castShadow = true;
  group.add(bag);

  // Simpul ikatan di puncak kantong: satu bungkahan simpul + ekor plastik
  // yang terjulur miring, ciri khas kresek yang sudah diikat.
  const knot = new THREE.Mesh(a.knotGeo, a.knotMat);
  knot.name = 'trash-bag-knot';
  knot.position.set(0.015, 0.278, -0.01);
  knot.scale.set(1.35, 0.85, 1.2);
  knot.castShadow = true;
  group.add(knot);
  const tail = new THREE.Mesh(a.knotGeo, a.knotMat);
  tail.name = 'trash-bag-tail';
  tail.position.set(0.075, 0.3, 0.015);
  tail.scale.set(0.5, 1.5, 0.42);
  tail.rotation.z = -0.75;
  group.add(tail);

  // Kaleng minuman tergeletak di samping kantong (tidak tertanam ke badannya).
  const can = new THREE.Mesh(a.canGeo, a.canMat);
  can.name = 'trash-can';
  can.position.set(0.27, 0.055, 0.04);
  can.rotation.set(0, 0.35 + variant * 0.4, Math.PI / 2 - 0.12);
  can.castShadow = true;
  group.add(can);
  const canBand = new THREE.Mesh(a.canBandGeo, a.canBandMat);
  canBand.position.set(0, 0, 0);
  can.add(canBand);
  // Bibir kaleng gelap di mulutnya supaya bentuk silindernya terbaca.
  for (const dir of [-1, 1]) {
    const rim = new THREE.Mesh(a.canRimGeo, a.canRimMat);
    rim.position.set(0, dir * 0.0675, 0);
    rim.rotation.x = Math.PI / 2;
    can.add(rim);
  }

  // Gelas kertas terguling dengan mulut menghadap ke atas.
  const cup = new THREE.Mesh(a.cupGeo, a.cupMat);
  cup.name = 'trash-cup';
  cup.position.set(-0.22, 0.06, 0.14);
  cup.rotation.set(-0.42, 0.35, 1.2);
  cup.castShadow = true;
  group.add(cup);
  const cupInside = new THREE.Mesh(a.cupInsideGeo, a.cupInsideMat);
  cupInside.position.set(0, -0.05, 0);
  cupInside.rotation.x = Math.PI / 2;
  cup.add(cupInside);

  // Sobekan kardus gepeng yang lebih lebar, salah satu sudutnya terlipat naik.
  const carton = new THREE.Mesh(a.cartonGeo, a.cartonMat);
  carton.name = 'trash-carton';
  carton.position.set(-0.09, 0.008, -0.16);
  carton.rotation.set(0.04, 0.55 + variant * 0.5, 0.03);
  carton.receiveShadow = true;
  group.add(carton);
  const cartonFlap = new THREE.Mesh(a.cartonFlapGeo, a.cartonMat);
  cartonFlap.name = 'trash-carton-flap';
  cartonFlap.position.set(-0.02, 0.05, 0.02);
  cartonFlap.rotation.set(-0.6, 0.3, 0.1);
  carton.add(cartonFlap);

  // Daun kering di sekitar tumpukan + satu yang tersangkut di atas kantong.
  for (let i = 0; i < 3; i++) {
    const leaf = new THREE.Mesh(a.leafGeo, a.leafMat);
    leaf.name = `trash-leaf-${i}`;
    const ang = variant * 1.3 + i * 2.1;
    leaf.position.set(Math.cos(ang) * 0.26, 0.012, Math.sin(ang) * 0.24);
    leaf.scale.set(2.1, 0.24, 1.35);
    leaf.rotation.set(0.06, ang, 0.04 * i);
    group.add(leaf);
  }
  const leafOnBag = new THREE.Mesh(a.leafGeo, a.leafMat);
  leafOnBag.name = 'trash-leaf-top';
  leafOnBag.position.set(-0.11, 0.235, 0.07);
  leafOnBag.scale.set(1.6, 0.22, 1.1);
  leafOnBag.rotation.set(0.1, 0.9 + variant, 0.12);
  group.add(leafOnBag);

  return group;
}
