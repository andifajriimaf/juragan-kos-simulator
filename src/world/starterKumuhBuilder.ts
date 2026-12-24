// Detail "Kos Warisan Terbengkalai" (Stage 1): plester kelupas, lumut, seng karat &
// terpal biru di atap, papan jendela 103, papan "TERIMA KOS" pudar, sulur liar, &
// rumput liar yang bisa dicabut. Ditambah detail Stage 2 (papan tamu + keran).
// Dipisah dari KosWorld; host menyediakan grup, tekstur, & material factory.

import * as THREE from 'three';
import { makeCanvasTexture, tagInteractable } from './kosUtils';
import { makeAbandonedWallTexture, makeCrackedCementTexture } from './stylized';

/** Bagian KosWorld yang diisi oleh builder detail kumuh awal. */
export interface StarterKumuhBuilderHost {
  readonly scene: THREE.Scene;
  readonly interactables: THREE.Object3D[];
  readonly roofGroup: THREE.Group;
  readonly starterKumuhGroup: THREE.Group;
  readonly starterRoofPatchGroup: THREE.Group;
  readonly starterRenovatedGroup: THREE.Group;
  readonly starterWeedGroups: Map<string, THREE.Group>;
  readonly starterWallMat: THREE.MeshStandardMaterial | null;
  readonly starterVerandaMat: THREE.MeshStandardMaterial | null;
  starterAbandonedWallTex: THREE.Texture | null;
  starterCleanVerandaTex: THREE.Texture | null;
  starterAbandonedVerandaTex: THREE.Texture | null;
  mat(color: number, roughness?: number, map?: THREE.Texture): THREE.MeshStandardMaterial;
  addBox(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
    parent?: THREE.Object3D,
    castShadow?: boolean,
    receiveShadow?: boolean
  ): THREE.Mesh;
}

/**
 * Satu helai rumput liar: pita tipis yang meruncing & melengkung ke samping,
 * dibuat sekali lalu dipakai bersama semua rumpun (geometri dibagi).
 */
function makeGrassBladeGeometry(height: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.06, height, 1, 4);
  geo.translate(0, height / 2, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, pos.getY(i) / height));
    // Lebar menyusut ke ujung & ujungnya melengkung, seperti helai rumput.
    pos.setX(i, pos.getX(i) * (1 - t * 0.86));
    pos.setZ(i, t * t * height * 0.42);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.userData.shared = true;
  return geo;
}

/**
 * Zona tumbuh rumput liar halaman (x, z): diberi kedalaman supaya rumpun
 * menyebar dua arah, bukan berbaris di satu garis. Total 16 rumpun.
 * `gapX` menjaga mulut gerbang tetap bersih.
 */
const WEED_ZONES: ReadonlyArray<{
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  count: number;
  gapX?: number;
}> = [
  { minX: -6.0, maxX: 6.0, minZ: -1.02, maxZ: -0.58, count: 4 }, // tepi teras
  { minX: -6.1, maxX: 6.1, minZ: 4.86, maxZ: 5.58, count: 4, gapX: 2.1 }, // tepi pagar depan
  { minX: -6.62, maxX: -6.14, minZ: -0.9, maxZ: 4.6, count: 3 }, // sisi kiri bangunan
  { minX: 6.14, maxX: 6.62, minZ: -0.9, maxZ: 4.6, count: 3 }, // sisi kanan bangunan
  { minX: -5.6, maxX: -2.7, minZ: 1.1, maxZ: 4.2, count: 1 }, // sela conblock kiri
  { minX: 2.7, maxX: 5.6, minZ: 1.1, maxZ: 4.2, count: 1 }, // sela conblock kanan
];

/** Acak-deterministik (LCG) supaya sebaran rumput sama di setiap sesi. */
function makeWeedRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildStarterKumuhDetailsGroup(host: StarterKumuhBuilderHost): void {
  // Stage 1 (Hari 1): Kosan Warisan Terbengkalai — plester kelupas bata, lumut, seng karat + terpal biru,
  // palang jendela 103, papan miring pudar, sulur liar di tiang, semen retak, & rumput liar.
  // Stage 2 (Cat Eksterior): Semua hilang -> starterRenovatedGroup (papan Tamu Wajib Lapor, keran air).
  // Stage 3 (fasad_mewah): Kos Berkah Residence modern mewah!
  if (host.starterWallMat) {
    host.starterAbandonedWallTex = makeAbandonedWallTexture();
    host.starterWallMat.map = host.starterAbandonedWallTex;
    host.starterWallMat.needsUpdate = true;
  }
  if (host.starterVerandaMat) {
    host.starterCleanVerandaTex = host.starterVerandaMat.map;
    host.starterAbandonedVerandaTex = makeCrackedCementTexture();
    host.starterVerandaMat.map = host.starterAbandonedVerandaTex;
    host.starterVerandaMat.needsUpdate = true;
  }

  const mossMat = host.mat(0x45582e, 0.96);
  const dampMat = host.mat(0x6b6356, 0.94);
  const plasterMat = host.mat(0x8c857b, 0.92);
  const oldWoodMat = host.mat(0x6b4d33, 0.94);
  const vineMat = host.mat(0x3b5e26, 0.95);

  // 1. Damp/moss water-damage stains & peeling plaster patches strictly on SOLID wall sections (NEVER across open doorways!)
  const wallPatches: [number, number, number, number, number][] = [
    [-5.68, 0.52, 0.45, 0.68, 0],
    [-3.18, 0.46, 0.85, 0.56, 1],
    [-2.02, 0.55, 0.48, 0.72, 0],
    [0.82, 0.48, 0.85, 0.58, 0],
    [2.02, 0.52, 0.48, 0.68, 1],
    [4.82, 0.5, 0.85, 0.6, 0],
    [5.68, 0.58, 0.42, 0.74, 1],
    [-3.2, 2.38, 0.72, 0.38, 2],
    [0.85, 2.42, 0.78, 0.38, 2],
    [4.85, 2.35, 0.68, 0.4, 2],
  ];
  for (const [px, py, pw, ph, kind] of wallPatches) {
    const m = kind === 0 ? mossMat : kind === 1 ? dampMat : plasterMat;
    host.addBox(pw, ph, 0.04, px, py, -3.4, m, host.starterKumuhGroup, false, false);
  }

  // 2. Cracked/stained patches on front concrete veranda floor
  for (const [vx, vz, vw, vd] of [
    [-4.6, -2.0, 1.35, 0.85],
    [-1.1, -2.45, 1.1, 0.7],
    [2.6, -1.9, 1.4, 0.9],
    [5.1, -2.6, 0.95, 0.75],
  ]) {
    host.addBox(vw, 0.02, vd, vx, 0.155, vz, dampMat, host.starterKumuhGroup, false, false);
  }

  // 3. Corrugated rusty zinc patches + faded blue leak tarp + moss patches on starter roof
  const corrugatedTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#7b8084';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) {
      ctx.fillStyle = x % 16 === 0 ? 'rgba(205,212,218,0.35)' : 'rgba(40,44,48,0.38)';
      ctx.fillRect(x, 0, 4, h);
    }
    ctx.fillStyle = 'rgba(138,56,22,0.58)';
    ctx.fillRect(12, 16, 52, 42);
    ctx.fillRect(62, 62, 48, 38);
    ctx.fillStyle = 'rgba(98,42,18,0.45)';
    ctx.fillRect(24, 74, 34, 28);
  });
  const texturedZincMat = new THREE.MeshStandardMaterial({ map: corrugatedTex, roughness: 0.86, metalness: 0.22 });
  const zincPatch = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.04, 1.75), texturedZincMat);
  zincPatch.position.set(2.35, 4.13, -2.5);
  zincPatch.rotation.set(0.34, 0, 0.03);
  host.starterRoofPatchGroup.add(zincPatch);
  const rustPatch = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.04, 1.45), texturedZincMat);
  rustPatch.position.set(-3.35, 4.17, -2.55);
  rustPatch.rotation.set(0.34, 0, -0.02);
  host.starterRoofPatchGroup.add(rustPatch);
  // Faded blue plastic tarp patched over roof leak
  const tarpMat = new THREE.MeshStandardMaterial({ color: 0x2563a6, roughness: 0.78 });
  const tarpPatch = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.038, 1.6), tarpMat);
  tarpPatch.position.set(-0.6, 4.22, -2.75);
  tarpPatch.rotation.set(0.34, 0, 0.04);
  host.starterRoofPatchGroup.add(tarpPatch);
  // Roof moss patches
  const roofMoss1 = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.03, 1.15), mossMat);
  roofMoss1.position.set(4.85, 4.02, -2.1);
  roofMoss1.rotation.x = 0.34;
  host.starterRoofPatchGroup.add(roofMoss1);
  const roofMoss2 = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.03, 1.05), mossMat);
  roofMoss2.position.set(-5.1, 3.98, -2.0);
  roofMoss2.rotation.x = 0.34;
  host.starterRoofPatchGroup.add(roofMoss2);
  host.roofGroup.add(host.starterRoofPatchGroup);

  // 4. Boarded wooden planks on Room 103 window + crooked faded "TERIMA KOS (LAMA KOSONG)" plaque (clear of WiFi router at x=-2!)
  const board1 = host.addBox(1.06, 0.15, 0.045, 5.275, 1.6, -3.35, oldWoodMat, host.starterKumuhGroup, false, false);
  board1.rotation.z = -0.16;
  const board2 = host.addBox(1.0, 0.14, 0.045, 5.275, 1.92, -3.34, oldWoodMat, host.starterKumuhGroup, false, false);
  board2.rotation.z = 0.11;

  const oldSignTex = makeCanvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#c7beaa';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#5c4b3b';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#4a3c31';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TERIMA KOS', w / 2, 54);
    ctx.font = '600 20px sans-serif';
    ctx.fillText('(LAMA KOSONG)', w / 2, 92);
    ctx.fillStyle = 'rgba(72,62,48,0.34)';
    ctx.fillRect(10, 82, 92, 38);
    ctx.fillRect(162, 10, 82, 34);
  });
  const oldSign = host.addBox(
    0.86,
    0.42,
    0.035,
    2.0,
    2.08,
    -3.35,
    new THREE.MeshStandardMaterial({ map: oldSignTex, roughness: 0.78 }),
    host.starterKumuhGroup,
    false,
    false
  );
  oldSign.rotation.z = -0.15;

  // 5. Creeping wild vines climbing the outer left & right veranda pillars
  const vineGeo = new THREE.DodecahedronGeometry(0.14, 0);
  for (const vx of [-6.0, 6.0]) {
    for (let i = 0; i < 10; i++) {
      const leaf = new THREE.Mesh(vineGeo, vineMat);
      leaf.scale.setScalar(0.85 + (i % 3) * 0.22);
      leaf.position.set(vx + Math.sin(i * 1.4) * 0.18, 0.34 + i * 0.26, -1.22 + Math.cos(i * 1.3) * 0.14);
      host.starterKumuhGroup.add(leaf);
    }
  }

  // 7. Wild weed clumps: tumbuh acak di tepi teras, tepi pagar, & sela conblock —
  //    bukan berjejer rapi — dan bisa dicabut satu-satu ala Harvest Moon!
  //    Sebaran memakai acak-deterministik supaya posisinya sama tiap kali dimuat.
  const weedRand = makeWeedRand(9137);
  const weedSpots: [number, number][] = [];
  for (const zone of WEED_ZONES) {
    for (let i = 0; i < zone.count; i++) {
      let x = zone.minX + weedRand() * (zone.maxX - zone.minX);
      if (zone.gapX) {
        // Jangan sampai rumpun tumbuh tepat di mulut gerbang.
        for (let attempt = 0; attempt < 8 && Math.abs(x) < zone.gapX; attempt++) {
          x = zone.minX + weedRand() * (zone.maxX - zone.minX);
        }
      }
      const z = zone.minZ + weedRand() * (zone.maxZ - zone.minZ);
      weedSpots.push([x, z]);
    }
  }
  // Satu geometri helai rumput berbagi: pita tipis yang meruncing & melengkung ke
  // ujung (bukan kerucut runcing), jadi rumpun terlihat seperti rumput liar sungguhan.
  const bladeGeo = makeGrassBladeGeometry(0.36);
  const weedBladeMat = new THREE.MeshStandardMaterial({
    color: 0x4e7a2c,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const dryWeedBladeMat = new THREE.MeshStandardMaterial({
    color: 0x8a7c46,
    roughness: 0.95,
    side: THREE.DoubleSide,
  });
  weedSpots.forEach(([wx, wz], wIdx) => {
    const weedId = `weed_${wIdx}`;
    const weedGrp = new THREE.Group();
    weedGrp.position.set(wx, 0, wz);
    // Tiap rumpun sedikit berbeda besar & arah hadapnya (tidak seragam).
    weedGrp.scale.setScalar(0.86 + (wIdx % 5) * 0.07);
    weedGrp.rotation.y = (wIdx * 1.7) % (Math.PI * 2);
    // 11 helai yang menyebar ke segala arah dengan tinggi & kemiringan berbeda,
    // supaya siluetnya berumbai (bukan tiga duri berdiri). Arah & besar rumpun
    // ikut diacak per rumpun agar tidak terlihat seragam.
    const BLADES = 11;
    for (let i = 0; i < BLADES; i++) {
      const blade = new THREE.Mesh(bladeGeo, i % 4 === 3 ? dryWeedBladeMat : weedBladeMat);
      const ang = i * 2.399 + wIdx * 0.7;
      const rad = 0.012 + (i % 3) * 0.03;
      blade.position.set(Math.cos(ang) * rad, 0, Math.sin(ang) * rad);
      // Urutan YXZ: helai dimiringkan dulu lalu diputar mengelilingi pangkalnya.
      blade.rotation.order = 'YXZ';
      blade.rotation.y = ang;
      blade.rotation.z = 0.16 + ((i * 3) % 5) * 0.1;
      blade.scale.set(0.85 + (i % 4) * 0.12, 0.7 + ((i * 5) % 7) * 0.1, 1);
      weedGrp.add(blade);
    }
    tagInteractable(weedGrp, {
      id: weedId,
      kind: 'weed',
      weedId,
      label: '🌿 Cabut Rumput Liar',
    });
    host.starterKumuhGroup.add(weedGrp);
    host.starterWeedGroups.set(weedId, weedGrp);
    host.interactables.push(weedGrp);
  });

  host.scene.add(host.starterKumuhGroup);

  // Stage 2 (Cat Eksterior / Renovasi Rapi): tidy veranda details (shown once painted, before Fasad Mewah)
  const cleanSignTex = makeCanvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#78350f';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TAMU WAJIB LAPOR', w / 2, 54);
    ctx.font = '600 18px sans-serif';
    ctx.fillText('1x24 JAM · KOS BERKAH', w / 2, 92);
  });
  host.addBox(
    0.86,
    0.42,
    0.035,
    2.0,
    2.08,
    -3.35,
    new THREE.MeshStandardMaterial({ map: cleanSignTex, roughness: 0.45 }),
    host.starterRenovatedGroup,
    false,
    false
  );
  // Wall water faucet on far-left veranda wall (di kiri kusen pintu Rumah Juragan)
  host.addBox(0.04, 0.62, 0.04, -5.92, 0.45, -3.36, host.mat(0x64748b, 0.55), host.starterRenovatedGroup, false, false);
  host.addBox(0.04, 0.04, 0.15, -5.92, 0.74, -3.28, host.mat(0x334155, 0.4), host.starterRenovatedGroup, false, false);
  host.starterRenovatedGroup.visible = false;
  host.scene.add(host.starterRenovatedGroup);
}
