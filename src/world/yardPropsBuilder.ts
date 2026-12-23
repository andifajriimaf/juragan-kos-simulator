import * as THREE from 'three';
import { makeAbandonedBrickTexture, makeBrickTexture, makeWallTexture, makeWoodTexture } from './stylized';
import { getPropTexture } from './propTextures';
import { tagInteractable } from './kosUtils';
import { addPropContactShadow } from './buildingContactShadows';
import { buildUpgradeLevelEmblem, type UpgradeLevelEmblemRefs } from './upgradeLevelEmblem';
import { buildYardAmbientDetails } from './yardAmbientDetails';

export interface YardPropCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  requireNoBlockB?: boolean;
  requireNoKolamMewah?: boolean;
}

export interface YardPropsBuilderHost {
  readonly scene: THREE.Scene;
  readonly colliders: YardPropCollider[];
  readonly interactables: THREE.Object3D[];
  readonly customPlantsGroup: THREE.Group;
  readonly questMarker: THREE.Group;
  readonly kumuhDecalGroup: THREE.Group;
  readonly currentKosName: string;
  exteriorFenceMat: THREE.MeshStandardMaterial | null;
  gatePillarMat: THREE.MeshStandardMaterial | null;
  gatePillarCleanTex: THREE.Texture | null;
  gatePillarAbandonedTex: THREE.Texture | null;
  rightFenceMesh: THREE.Mesh | null;
  gateSignMesh: THREE.Mesh | null;
  oldGardenBench: THREE.Group | null;
  gateBannerMesh: THREE.Object3D | null;
  gateBannerPlaceholder: THREE.Mesh | null;
  upgradeTierEmblem?: UpgradeLevelEmblemRefs | null;
  mat(color: number, roughness?: number, map?: THREE.Texture, mutable?: boolean): THREE.MeshStandardMaterial;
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
  makeGateSignTexture(name: string, painted?: boolean, themeId?: string | null): THREE.CanvasTexture;
}

export function buildYardPropsAndEarlyPolish(host: YardPropsBuilderHost): void {
  if (!host.exteriorFenceMat) {
    // Pagar plester bertekstur (mutable agar aman diganti warna/tekstur saat upgrade cat/tema)
    host.exteriorFenceMat = host.mat(0xf0dfd0, 0.86, makeWallTexture(), true);
  }
  const wallFenceMat = host.exteriorFenceMat;
  // Tiang gerbang pintu masuk bata: awalnya kusam/berlumut, jadi bata rapi begitu upgrade cat dibeli
  if (!host.gatePillarAbandonedTex) {
    host.gatePillarAbandonedTex = makeAbandonedBrickTexture();
  }
  if (!host.gatePillarCleanTex) {
    host.gatePillarCleanTex = makeBrickTexture();
  }
  if (!host.gatePillarMat) {
    host.gatePillarMat = host.mat(0xb8aea0, 0.94, host.gatePillarAbandonedTex, true);
  }
  const brickMat = host.gatePillarMat;
  const fenceCapMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.42,
    metalness: 0.65,
    map: getPropTexture('brushedSteel'),
  });
  const fencePlinthMat = host.mat(0x64748b, 0.88);
  const sconceIronMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.44,
    metalness: 0.7,
    map: getPropTexture('brushedSteel'),
  });
  const sconceGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.72,
    roughness: 0.25,
  });

  host.addBox(0.3, 1.25, 13.8, -8.0, 0.62, -0.8, wallFenceMat);
  host.addBox(0.42, 0.09, 13.84, -8.0, 1.29, -0.8, fenceCapMat, host.scene, false, true);
  host.addBox(0.36, 0.12, 13.74, -8.0, 0.06, -0.8, fencePlinthMat, host.scene, false, true);
  host.colliders.push({ minX: -8.3, maxX: -7.7, minZ: -8.0, maxZ: 6.2 });
  host.rightFenceMesh = host.addBox(0.3, 1.25, 13.8, 8.0, 0.62, -0.8, wallFenceMat);
  // Tutup & plinth pagar kanan ikut anak dari rightFenceMesh agar tersembunyi saat Blok B dibangun
  host.addBox(0.42, 0.09, 13.84, 0, 0.67, 0, fenceCapMat, host.rightFenceMesh, false, true);
  host.addBox(0.36, 0.12, 13.74, 0, -0.56, 0, fencePlinthMat, host.rightFenceMesh, false, true);
  host.colliders.push({ minX: 7.7, maxX: 8.3, minZ: -8.0, maxZ: 6.2, requireNoBlockB: true });
  host.addBox(6.4, 1.15, 0.3, -4.8, 0.58, 5.9, wallFenceMat);
  host.addBox(6.46, 0.09, 0.4, -4.8, 1.195, 5.9, fenceCapMat, host.scene, false, true);
  host.addBox(6.36, 0.12, 0.36, -4.8, 0.06, 5.9, fencePlinthMat, host.scene, false, true);
  host.colliders.push({ minX: -8.2, maxX: -1.6, minZ: 5.65, maxZ: 6.15 });
  host.addBox(6.4, 1.15, 0.3, 4.8, 0.58, 5.9, wallFenceMat);
  host.addBox(6.46, 0.09, 0.4, 4.8, 1.195, 5.9, fenceCapMat, host.scene, false, true);
  host.addBox(6.36, 0.12, 0.36, 4.8, 0.06, 5.9, fencePlinthMat, host.scene, false, true);
  host.colliders.push({ minX: 1.6, maxX: 8.2, minZ: 5.65, maxZ: 6.15 });

  host.addBox(0.48, 2.35, 0.48, -1.65, 1.18, 5.9, brickMat);
  host.addBox(0.48, 2.35, 0.48, 1.65, 1.18, 5.9, brickMat);
  // Alas & lampu sconce hangat di tiang gerbang (senada dengan tiang gerbang Blok B)
  for (const gx of [-1.65, 1.65]) {
    host.addBox(0.56, 0.22, 0.56, gx, 0.12, 5.9, fencePlinthMat, host.scene, false, true);
    host.addBox(0.2, 0.05, 0.16, gx, 1.62, 6.2, sconceIronMat, host.scene, false, false);
    host.addBox(0.15, 0.22, 0.14, gx, 1.75, 6.2, sconceGlowMat, host.scene, false, false);
    host.addBox(0.22, 0.05, 0.18, gx, 1.88, 6.2, sconceIronMat, host.scene, false, false);
  }
  host.colliders.push({ minX: -1.95, maxX: -1.35, minZ: 5.60, maxZ: 6.20 });
  host.colliders.push({ minX: 1.35, maxX: 1.95, minZ: 5.60, maxZ: 6.20 });

  // Plang kosan: papan kayu tua yang mulai lapuk sebelum kos dicat (tekstur pudar),
  // lalu dipasangi papan dicat rapi begitu upgrade cat/tema dibeli (lihat syncGateSignAppearance).
  const signTex = host.makeGateSignTexture(host.currentKosName);
  const signFrameMat = host.mat(0x4a3a2c, 0.82, getPropTexture('wood'));
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 0.92, 0.14),
    [
      signFrameMat,
      signFrameMat,
      signFrameMat,
      signFrameMat,
      new THREE.MeshBasicMaterial({ map: signTex }),
      new THREE.MeshBasicMaterial({ map: signTex }),
    ]
  );
  signBoard.position.set(0, 2.68, 5.9);
  signBoard.castShadow = true;
  host.gateSignMesh = signBoard;
  host.scene.add(signBoard);
  // Bingkai kayu tipis mengelilingi papan: plang tampak dipasang rapi, bukan papan telanjang.
  for (const by of [3.17, 2.19]) {
    host.addBox(3.72, 0.07, 0.18, 0, by, 5.9, signFrameMat, host.scene, false, false);
  }
  for (const bx of [-1.83, 1.83]) {
    host.addBox(0.07, 1.05, 0.18, bx, 2.68, 5.9, signFrameMat, host.scene, false, false);
  }
  // Emblem 5 bintang "Tingkat Kos" di atas plang gerbang; menyala bertahap sesuai upgrade.
  host.upgradeTierEmblem = buildUpgradeLevelEmblem(host.scene);

  const bench = new THREE.Group();
  bench.position.set(-4.3, 0, 4.15);
  bench.rotation.y = Math.PI;
  // Bayangan kontak lembut di bawah bangku taman supaya tidak terlihat melayang.
  addPropContactShadow(bench, 0, 0, 1.2);
  // Kayu jati taman termakan cuaca: pakai tekstur motif kayu properti yang sudah ada (hemat memori)
  const bWood = host.mat(0xb56b34, 0.76, getPropTexture('wood'));
  // Besi tempa taman: logam sikat, roughness tinggi (kusam kena cuaca) + metalness baja
  const bIron = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.44,
    metalness: 0.72,
    map: getPropTexture('brushedSteel'),
  });
  const bBrass = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.32,
    metalness: 0.82,
    map: getPropTexture('brushedSteel'),
  });

  for (const sz of [-0.18, -0.06, 0.06, 0.18]) {
    host.addBox(1.86, 0.045, 0.095, 0, 0.45, sz, bWood, bench);
  }
  for (let bi = 0; bi < 3; bi++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.095, 0.04), bWood);
    slat.position.set(0, 0.62 + bi * 0.125, -0.24 - bi * 0.025);
    slat.rotation.x = -0.18;
    slat.castShadow = true;
    slat.receiveShadow = true;
    bench.add(slat);
  }
  for (const lx of [-0.76, 0.76]) {
    host.addBox(0.055, 0.44, 0.055, lx, 0.22, 0.2, bIron, bench);
    host.addBox(0.055, 0.44, 0.055, lx, 0.22, -0.2, bIron, bench);
    host.addBox(0.045, 0.04, 0.44, lx, 0.16, 0, bIron, bench, false, false);
    host.addBox(0.05, 0.045, 0.48, lx, 0.42, 0, bIron, bench, false, false);
    const backBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.54, 0.045), bIron);
    backBar.position.set(lx, 0.7, -0.25);
    backBar.rotation.x = -0.18;
    backBar.castShadow = true;
    bench.add(backBar);
    host.addBox(0.05, 0.2, 0.045, lx, 0.53, 0.18, bIron, bench, false, false);
    host.addBox(0.06, 0.04, 0.44, lx, 0.63, -0.02, bIron, bench);
    host.addBox(0.024, 0.012, 0.024, lx, 0.476, 0.18, bBrass, bench, false, false);
    host.addBox(0.024, 0.012, 0.024, lx, 0.476, -0.18, bBrass, bench, false, false);
  }
  host.addBox(0.04, 0.035, 0.44, 0, 0.415, 0, bIron, bench, false, false);
  host.addBox(1.52, 0.035, 0.035, 0, 0.22, -0.18, bIron, bench, false, false);
  tagInteractable(bench, {
    id: 'garden_bench',
    kind: 'garden_bench',
    label: 'Duduk Santai di Kursi Taman',
  });
  host.oldGardenBench = bench;
  host.scene.add(bench);
  host.interactables.push(bench);
  host.colliders.push({ minX: -5.25, maxX: -3.35, minZ: 3.8, maxZ: 4.5, requireNoKolamMewah: true });

  host.scene.add(host.customPlantsGroup);

  // Early game polish: bobbing quest arrow, banner mount, initial kumuh decals
  const arrowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xea580c,
    emissiveIntensity: 0.55,
    roughness: 0.3,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 6), arrowMat);
  cone.rotation.x = Math.PI;
  cone.position.y = -0.1;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 6), arrowMat);
  stem.position.y = 0.14;
  host.questMarker.add(cone, stem);
  host.questMarker.visible = false;
  host.scene.add(host.questMarker);

  const bannerCanvas = document.createElement('canvas');
  bannerCanvas.width = 512;
  bannerCanvas.height = 192;
  const bctx = bannerCanvas.getContext('2d')!;
  bctx.fillStyle = '#dc2626';
  bctx.fillRect(0, 0, 512, 192);
  bctx.strokeStyle = '#facc15';
  bctx.lineWidth = 10;
  bctx.strokeRect(8, 8, 496, 176);
  bctx.fillStyle = '#fef08a';
  bctx.font = 'bold 54px system-ui, sans-serif';
  bctx.textAlign = 'center';
  bctx.fillText('TERIMA KOS', 256, 86);
  bctx.fillStyle = '#ffffff';
  bctx.font = 'bold 26px system-ui, sans-serif';
  bctx.fillText('KAMAR BERSIH • WIFI • STRATEGIS', 256, 140);
  const bannerTex = new THREE.CanvasTexture(bannerCanvas);
  bannerTex.colorSpace = THREE.SRGBColorSpace;

  const bannerMount = new THREE.Group();
  bannerMount.position.set(-3.6, 1.74, 5.92);
  const poleMat = host.mat(0x334155, 0.45);
  const poleL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8), poleMat);
  poleL.position.set(-0.92, -0.36, 0);
  const poleR = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8), poleMat);
  poleR.position.set(0.92, -0.36, 0);
  const installedGroup = new THREE.Group();
  const installedMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.15, 0.8),
    new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.55, side: THREE.DoubleSide })
  );
  installedGroup.add(installedMesh, poleL, poleR);
  installedGroup.visible = false;
  host.gateBannerMesh = installedGroup;
  bannerMount.add(installedGroup);

  const placeholderMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.62, 0.06),
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xd97706,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.42,
    })
  );
  host.gateBannerPlaceholder = placeholderMesh;
  bannerMount.add(placeholderMesh);

  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 1.0, 0.55),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  bannerMount.add(hitBox);
  tagInteractable(bannerMount, {
    id: 'banner_kos',
    kind: 'banner_kos',
    label: 'Pasang Spanduk "TERIMA KOS"',
  });
  host.interactables.push(hitBox);
  host.scene.add(bannerMount);

  const mossMat = new THREE.MeshStandardMaterial({
    color: 0x4d5d42,
    roughness: 0.95,
    transparent: true,
    opacity: 0.48,
  });
  const stainMat = new THREE.MeshStandardMaterial({
    color: 0x78716c,
    roughness: 0.98,
    transparent: true,
    opacity: 0.42,
  });
  for (const px of [-7.28, -2.5, 2.5, 7.28]) {
    const moss = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.52), mossMat);
    moss.position.set(px, 0.42, -3.41);
    host.kumuhDecalGroup.add(moss);
    const stain = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.44), stainMat);
    stain.position.set(px, 2.55, -3.41);
    host.kumuhDecalGroup.add(stain);
  }
  host.scene.add(host.kumuhDecalGroup);
  // Detail dekorasi lingkungan: kotak surat di tiang gerbang & pot hias di sudut halaman.
  buildYardAmbientDetails(host);
}
