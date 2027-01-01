import { laundryRateLabel } from '../game/economy/laundryService.ts';
import { batchLaundryProps } from './cozyLaundry.ts';
// Peningkatan realisme Usaha Laundry (eksterior ruko, busa mesin cuci & LED status,
// rak orderan siap ambil dinamis, jerigen 5L, uap setrika/pengering pooled, & lampu adaptif).
// Semua fungsi update per-frame zero-allocation dan ringan di GPU HP.

import * as THREE from 'three';
import type { LaundryMachineState, LaundryState } from '../types';
import { stepLaundrySign, type LaundrySign } from './laundrySign.ts';
import { makeCanvasTexture } from './kosUtils.ts';
import type { SideBusinessHost } from './sideBusinessBuilder';

export interface LaundryLedAppearance {
  washerHex: number;
  washerEmissiveHex: number;
  washerIntensity: number;
  dryerHex: number;
  dryerEmissiveHex: number;
  dryerIntensity: number;
}

export interface LaundryLightingAppearance {
  interiorIntensity: number;
  pendantEmissiveIntensity: number;
  openSignEmissiveIntensity: number;
  outdoorAcFanSpeed: number;
}

export interface LaundrySteamPuffRef {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshBasicMaterial;
  readonly baseX: number;
  readonly baseY: number;
  readonly baseZ: number;
  readonly phase: number;
  readonly kind: 'iron' | 'dryer';
  readonly machineIndex?: number;
}

export interface LaundryRealismRefs {
  sign: LaundrySign | null;
  pickupBundles: THREE.Object3D[];
  steamPuffs: LaundrySteamPuffRef[];
  interiorLight: THREE.PointLight | null;
  pendantMats: THREE.MeshStandardMaterial[];
  openSignMat: THREE.MeshStandardMaterial | null;
  outdoorAcFan: THREE.Object3D | null;
}

export function createEmptyLaundryRealismRefs(): LaundryRealismRefs {
  return {
    sign: null,
    pickupBundles: [],
    steamPuffs: [],
    interiorLight: null,
    pendantMats: [],
    openSignMat: null,
    outdoorAcFan: null,
  };
}

/** Hitung warna & intensitas LED panel kontrol mesin cuci/pengering (zero-alloc). */
export function computeLaundryMachineLedState(
  status: LaundryMachineState['status'],
  elapsed: number,
  machineIndex: number,
  out: LaundryLedAppearance = { washerHex: 0, washerEmissiveHex: 0, washerIntensity: 0, dryerHex: 0, dryerEmissiveHex: 0, dryerIntensity: 0 }
): LaundryLedAppearance {
  const pulse = 0.85 + 0.3 * Math.sin(elapsed * 5.2 + machineIndex * 1.1);
  const doneBlink = 0.65 + 0.65 * Math.abs(Math.sin(elapsed * 4.2 + machineIndex * 0.9));
  switch (status) {
    case 'prep_wash':
      out.washerHex = 0xfbbf24;
      out.washerEmissiveHex = 0xd97706;
      out.washerIntensity = 0.9;
      out.dryerHex = 0x94a3b8;
      out.dryerEmissiveHex = 0x475569;
      out.dryerIntensity = 0.2;
      return out;
    case 'washing':
      out.washerHex = 0x38bdf8;
      out.washerEmissiveHex = 0x0284c7;
      out.washerIntensity = pulse;
      out.dryerHex = 0x94a3b8;
      out.dryerEmissiveHex = 0x475569;
      out.dryerIntensity = 0.2;
      return out;
    case 'washed':
      out.washerHex = 0x4ade80;
      out.washerEmissiveHex = 0x16a34a;
      out.washerIntensity = 1.0;
      out.dryerHex = 0xfbbf24;
      out.dryerEmissiveHex = 0xd97706;
      out.dryerIntensity = 0.85;
      return out;
    case 'drying':
      out.washerHex = 0x94a3b8;
      out.washerEmissiveHex = 0x475569;
      out.washerIntensity = 0.2;
      out.dryerHex = 0xfb923c;
      out.dryerEmissiveHex = 0xea580c;
      out.dryerIntensity = pulse;
      return out;
    case 'done':
      out.washerHex = 0x94a3b8;
      out.washerEmissiveHex = 0x475569;
      out.washerIntensity = 0.25;
      out.dryerHex = 0x4ade80;
      out.dryerEmissiveHex = 0x22c55e;
      out.dryerIntensity = doneBlink;
      return out;
    default:
      out.washerHex = 0x94a3b8;
      out.washerEmissiveHex = 0x475569;
      out.washerIntensity = 0.25;
      out.dryerHex = 0x94a3b8;
      out.dryerEmissiveHex = 0x475569;
      out.dryerIntensity = 0.2;
      return out;
  }
}

/** Hitung jumlah bungkusan plastik yang tampil di rak orderan siap ambil (0..maxSlots). */
export function computeVisiblePickupBundles(
  laundry: Pick<LaundryState, 'machines' | 'customers' | 'held'> | null | undefined,
  maxSlots = 9
): number {
  if (!laundry || maxSlots <= 0) return 0;
  let score = 0;
  for (let i = 0; i < laundry.machines.length; i++) {
    const s = laundry.machines[i].status;
    if (s === 'done') score += 2;
    else if (s === 'drying' || s === 'washed' || s === 'washing') score += 1;
  }
  for (let i = 0; i < laundry.customers.length; i++) {
    if (laundry.customers[i].status === 'waiting_pickup') score += 2;
    else if (laundry.customers[i].status === 'waiting_dropoff') score += 1;
  }
  if (laundry.held && laundry.held.clean) score += 1;
  return Math.max(0, Math.min(maxSlots, score));
}

/** Hitung intensitas lampu interior, neon "BUKA", & kecepatan kipas outdoor AC sesuai jam & status buka. */
export function computeLaundryLightingState(
  hour: number,
  isOpen: boolean
): LaundryLightingAppearance {
  const h = ((hour % 24) + 24) % 24;
  const isNight = h >= 19 || h < 6;
  const isDuskOrDawn = (h >= 6 && h < 8) || (h >= 17 && h < 19);
  if (!isOpen) return {
    interiorIntensity: isNight ? 0.26 : 0.12,
    pendantEmissiveIntensity: 0.04,
    openSignEmissiveIntensity: 0,
    outdoorAcFanSpeed: 0,
  };
  if (isNight) {
    return {
      interiorIntensity: 1.95,
      pendantEmissiveIntensity: 1.35,
      openSignEmissiveIntensity: 1.45,
      outdoorAcFanSpeed: 5.5,
    };
  }
  if (isDuskOrDawn) {
    return {
      interiorIntensity: 1.45,
      pendantEmissiveIntensity: 0.85,
      openSignEmissiveIntensity: 1.35,
      outdoorAcFanSpeed: 6.0,
    };
  }
  return {
    interiorIntensity: 0.88,
    pendantEmissiveIntensity: 0.35,
    openSignEmissiveIntensity: 0.55,
    outdoorAcFanSpeed: 6.5,
  };
}

/** Tekstur busa sabun & pusaran air (128×128 ringan) pengganti waterDisc biru polos. */
export function makeSoapFoamTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const bg = ctx.createRadialGradient(cx, cy, 6, cx, cy, w * 0.48);
    bg.addColorStop(0, 'rgba(186, 230, 253, 0.72)');
    bg.addColorStop(0.55, 'rgba(56, 189, 248, 0.56)');
    bg.addColorStop(1, 'rgba(14, 165, 233, 0.25)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.48, 0, Math.PI * 2);
    ctx.fill();

    // Pusaran busa melingkar
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.lineWidth = 4;
    for (let s = 0; s < 3; s++) {
      const start = (s * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 18 + s * 13, start, start + Math.PI * 0.85);
      ctx.stroke();
    }

    // Gelembung sabun putih berbagai ukuran
    const bubbles: readonly [number, number, number][] = [
      [34, 42, 10],
      [52, 28, 7],
      [84, 38, 11],
      [96, 62, 8],
      [78, 92, 12],
      [48, 96, 9],
      [30, 74, 8],
      [62, 64, 6],
      [70, 52, 5],
      [44, 58, 6],
    ];
    for (const [bx, by, r] of bubbles) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.beginPath();
      ctx.arc(bx - r * 0.3, by - r * 0.3, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** Tekstur puff uap lembut (64×64) untuk pool uap setrika & pengering. */
function makeSteamPuffTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(64, 64, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const grad = ctx.createRadialGradient(cx, cy, 3, cx, cy, w * 0.46);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    grad.addColorStop(0.55, 'rgba(241, 245, 249, 0.36)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  });
}

/** Pasang kanopi/awning depan, neon "BUKA", papan A-frame promo, & unit outdoor AC. */
export function buildLaundryExteriorEnhancements(
  host: SideBusinessHost,
  g: THREE.Group,
  roofGrp: THREE.Group,
  isLuxLaundry: boolean,
  refs: LaundryRealismRefs
): void {
  const slateDarkMat = host.mat(0x1e293b, 0.48);
  const frameMat = host.mat(0x64748b, 0.42);

  // 1. Kanopi / Awning depan bergaris (ikut sembunyi bersama roofGrp saat Juragan masuk)
  const awningTex = makeCanvasTexture(128, 64, (ctx, w, h) => {
    const stripeW = 16;
    const c1 = isLuxLaundry ? '#174b42' : '#0284c7';
    const c2 = isLuxLaundry ? '#23584b' : '#f8fafc';
    for (let x = 0; x < w; x += stripeW) {
      ctx.fillStyle = (x / stripeW) % 2 === 0 ? c1 : c2;
      ctx.fillRect(x, 0, stripeW, h);
    }
    ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
    ctx.fillRect(0, h - 8, w, 8);
  });
  awningTex.wrapS = THREE.RepeatWrapping;
  awningTex.repeat.set(4, 1);
  const awningMat = new THREE.MeshStandardMaterial({
    map: awningTex,
    roughness: 0.78,
    metalness: 0.04,
  });
  const awning = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.08, 0.92), awningMat);
  awning.position.set(0, 3.22, 4.18);
  awning.rotation.x = 0.28;
  roofGrp.add(awning);
  // Lis depan kanopi + 3 braket besi
  host.addBox(9.62, 0.12, 0.04, 0, 3.04, 4.62, awningMat, roofGrp, false, false);
  for (const bx of [-4.2, 0, 4.2]) {
    host.addBox(0.05, 0.05, 0.85, bx, 3.24, 4.12, slateDarkMat, roofGrp, false, false);
  }

  // 2. Neon Sign "BUKA" di etalase kaca depan-kanan (menyala saat buka/malam)
  const openTex = makeCanvasTexture(256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BUKA', w / 2, h / 2 - 4);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('LAUNDRY KILAT', w / 2, h - 16);
  });
  const openSignMat = new THREE.MeshStandardMaterial({
    map: openTex,
    emissive: 0x38bdf8,
    emissiveMap: openTex,
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });
  host.addBox(0.92, 0.36, 0.05, 2.95, 2.18, 3.74, slateDarkMat, g, false, false);
  const openFace = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.3), openSignMat);
  openFace.position.set(2.95, 2.18, 3.772);
  g.add(openFace);
  refs.openSignMat = openSignMat;

  // 3. Papan Promo A-Frame di teras depan kiri (di luar jalur pintu masuk)
  const aframeGrp = new THREE.Group();
  aframeGrp.position.set(-3.85, 0.14, 4.35);
  aframeGrp.rotation.y = 0.24;
  const promoTex = makeCanvasTexture(192, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('REGULER', w / 2, 54);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(laundryRateLabel(true), w / 2, 98);
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('KILAT', w / 2, 152);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(laundryRateLabel(true, 'kilat'), w / 2, 206);
  });
  const woodMat = host.mat(0x9a6b3e, 0.78);
  const promoMat = new THREE.MeshStandardMaterial({ map: promoTex, roughness: 0.72 });
  const frontBoard = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.84, 0.03), woodMat);
  frontBoard.position.set(0, 0.42, 0.12);
  frontBoard.rotation.x = -0.22;
  aframeGrp.add(frontBoard);
  const promoFace = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.72), promoMat);
  promoFace.position.set(0, 0.43, 0.142);
  promoFace.rotation.x = -0.22;
  aframeGrp.add(promoFace);
  const backBoard = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.84, 0.03), woodMat);
  backBoard.position.set(0, 0.42, -0.12);
  backBoard.rotation.x = 0.22;
  aframeGrp.add(backBoard);
  g.add(aframeGrp);

  // 4. Unit Outdoor AC di dinding samping kanan (x = +5.08, y = 2.05, z = -1.65)
  const acGrp = new THREE.Group();
  acGrp.position.set(5.06, 2.05, -1.65);
  host.addBox(0.32, 0.56, 0.78, 0, 0, 0, host.mat(0xe2e8f0, 0.46), acGrp, false, true);
  // Braket siku dinding
  for (const bz of [-0.28, 0.28]) {
    host.addBox(0.34, 0.04, 0.04, -0.02, -0.3, bz, frameMat, acGrp, false, false);
    host.addBox(0.04, 0.24, 0.04, -0.16, -0.4, bz, frameMat, acGrp, false, false);
  }
  // Kisi kipas melingkar + bilah kipas berputar
  const grillRing = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 4, 12), slateDarkMat);
  grillRing.rotation.y = Math.PI / 2;
  grillRing.position.set(0.165, 0, -0.12);
  acGrp.add(grillRing);
  const fanPivot = new THREE.Group();
  fanPivot.position.set(0.158, 0, -0.12);
  for (let b = 0; b < 3; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.17, 0.055), slateDarkMat);
    const a = (b * Math.PI * 2) / 3;
    blade.position.set(0, Math.cos(a) * 0.08, Math.sin(a) * 0.08);
    blade.rotation.x = a;
    fanPivot.add(blade);
  }
  acGrp.add(fanPivot);
  // Pipa tembaga dari outdoor AC masuk ke dinding
  host.addBox(0.22, 0.04, 0.04, -0.12, -0.15, 0.4, host.mat(0xb45309, 0.42), acGrp, false, false);
  g.add(acGrp);
  refs.outdoorAcFan = fanPivot;
}

/** Bangun rak orderan siap ambil (pickup rack) dinamis dengan 9 bungkusan plastik + nota. */
export function buildLaundryPickupRack(
  host: SideBusinessHost,
  g: THREE.Group,
  x: number,
  z: number,
  rotY: number,
  refs: LaundryRealismRefs
): void {
  const rackGrp = new THREE.Group();
  rackGrp.position.set(x, 0.14, z);
  rackGrp.rotation.y = rotY;

  const ironMat = host.mat(0x334155, 0.45);
  const shelfWoodMat = host.mat(0xc89b66, 0.72);
  // 4 tiang besi sudut
  for (const [px, pz] of [[-0.64, -0.22], [0.64, -0.22], [-0.64, 0.22], [0.64, 0.22]] as const) {
    host.addBox(0.04, 1.56, 0.04, px, 0.78, pz, ironMat, rackGrp, false, false);
  }
  // 3 papan susun
  const shelfYs = [0.36, 0.88, 1.4];
  for (const sy of shelfYs) {
    host.addBox(1.34, 0.04, 0.46, 0, sy, 0, shelfWoodMat, rackGrp, false, true);
  }
  // Papan label kecil "SIAP AMBIL" di atas rak
  const labelTex = makeCanvasTexture(256, 48, (ctx, w, h) => {
    ctx.fillStyle = '#1d5a4b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ORDER SIAP AMBIL', w / 2, h / 2);
  });
  const labelFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.17),
    new THREE.MeshBasicMaterial({ map: labelTex })
  );
  labelFace.position.set(0, 1.62, 0.225);
  rackGrp.add(labelFace);

  // Pre-build 9 bungkusan baju plastik bening bertempel nota warna-warni (toggle .visible dinamis)
  const clothPalette = [0xf8fafc, 0xbae6fd, 0xfecdd3, 0xfef08a, 0xbbf7d0, 0xddd6fe];
  const notePalette = [0xfef08a, 0xfda4af, 0x93c5fd, 0x86efac];
  const wrapMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.22,
    metalness: 0.05,
    transparent: true,
    opacity: 0.36,
  });

  let idx = 0;
  for (let row = 0; row < shelfYs.length; row++) {
    const sy = shelfYs[row];
    for (let col = 0; col < 3; col++) {
      const bx = -0.4 + col * 0.4;
      const bundle = new THREE.Group();
      bundle.position.set(bx, sy + 0.02, 0);
      // 2 lapis pakaian terlipat
      host.addBox(0.3, 0.08, 0.32, 0, 0.04, 0, host.mat(clothPalette[idx % clothPalette.length], 0.88), bundle, false, false);
      host.addBox(0.28, 0.075, 0.3, 0, 0.115, 0, host.mat(clothPalette[(idx + 2) % clothPalette.length], 0.88), bundle, false, false);
      // Bungkus plastik bening sedikit lebih besar (offset +0.015 agar nol z-fighting)
      host.addBox(0.33, 0.18, 0.35, 0, 0.095, 0, wrapMat, bundle, false, false);
      // Stiker nota warna-warni di sisi depan bungkusan
      host.addBox(0.11, 0.08, 0.008, 0.06, 0.1, 0.182, host.mat(notePalette[idx % notePalette.length], 0.85), bundle, false, false);
      batchLaundryProps(bundle);
      bundle.visible = false;
      rackGrp.add(bundle);
      refs.pickupBundles.push(bundle);
      idx++;
    }
  }
  g.add(rackGrp);
}

/** Tambah deretan jerigen deterjen & pelembut 5L di rak belakang + pool uap setrika/pengering. */
export function buildLaundryInteriorDetails(
  host: SideBusinessHost,
  g: THREE.Group,
  refs: LaundryRealismRefs
): void {
  // 1. Deretan 4 jerigen 5L deterjen & pelembut di samping dispenser/rak belakang (lx: -2.55 .. -1.9, lz: -3.28)
  const jerrySpecs: readonly { x: number; y: number; z: number; color: number }[] = [
    { x: -2.42, y: 1.62, z: -3.38, color: 0x0284c7 }, // Deterjen cair biru
    { x: -2.14, y: 1.62, z: -3.38, color: 0xec4899 }, // Pelembut pink
    { x: -1.88, y: 1.62, z: -3.38, color: 0x8b5cf6 }, // Pewangi lavender
    { x: -3.95, y: 2.46, z: -3.44, color: 0xf59e0b }, // Anti-noda kuning
  ];
  const capMat = host.mat(0xf8fafc, 0.35);
  const labelMat = host.mat(0xffffff, 0.75);
  for (const spec of jerrySpecs) {
    const jGrp = new THREE.Group();
    jGrp.position.set(spec.x, spec.y, spec.z);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: spec.color,
      roughness: 0.34,
      metalness: 0.04,
      transparent: true,
      opacity: 0.88,
    });
    // Badan jerigen 5L + leher + tutup + pegangan + stiker label depan
    host.addBox(0.18, 0.28, 0.14, 0, 0.14, 0, bodyMat, jGrp, false, false);
    host.addBox(0.055, 0.05, 0.055, 0.04, 0.3, 0, capMat, jGrp, false, false);
    host.addBox(0.04, 0.14, 0.04, -0.095, 0.18, 0, bodyMat, jGrp, false, false);
    host.addBox(0.13, 0.11, 0.008, 0, 0.14, 0.075, labelMat, jGrp, false, false);
    batchLaundryProps(jGrp);
    g.add(jGrp);
  }

  // 2. Pool 7 puff uap setrika & pengering (shared PlaneGeometry + shared texture, zero-alloc di update)
  const steamGeo = new THREE.PlaneGeometry(0.28, 0.28);
  const steamTex = makeSteamPuffTexture();
  const steamSpots: readonly {
    x: number;
    y: number;
    z: number;
    kind: 'iron' | 'dryer';
    phase: number;
    machineIndex?: number;
  }[] = [
    { x: 4.18, y: 1.18, z: -2.02, kind: 'iron', phase: 0.0 },
    { x: 4.22, y: 1.18, z: -2.14, kind: 'iron', phase: 0.5 },
    { x: 4.18, y: 1.18, z: -0.22, kind: 'iron', phase: 0.25 },
    { x: 4.22, y: 1.18, z: -0.34, kind: 'iron', phase: 0.75 },
    { x: -0.65, y: 2.08, z: -2.92, kind: 'dryer', phase: 0.1, machineIndex: 0 },
    { x: 0.45, y: 2.08, z: -2.92, kind: 'dryer', phase: 0.45, machineIndex: 1 },
    { x: 1.55, y: 2.08, z: -2.92, kind: 'dryer', phase: 0.8, machineIndex: 2 },
  ];
  for (const spot of steamSpots) {
    const material = new THREE.MeshBasicMaterial({
      map: steamTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(steamGeo, material);
    mesh.position.set(spot.x, spot.y, spot.z);
    mesh.visible = false;
    g.add(mesh);
    refs.steamPuffs.push({
      mesh,
      material,
      baseX: spot.x,
      baseY: spot.y,
      baseZ: spot.z,
      phase: spot.phase,
      kind: spot.kind,
      machineIndex: spot.machineIndex,
    });
  }
}

/** Update animasi uap pooled, rak pickup dinamis, lampu adaptif siang/malam, & kipas outdoor AC (zero-alloc). */
export function stepLaundryRealismEffects(
  refs: LaundryRealismRefs,
  dt: number,
  elapsed: number,
  hour: number,
  laundry: LaundryState | null | undefined
): void {
  // 1. Rak orderan siap ambil dinamis
  if (refs.pickupBundles.length > 0) {
    const visibleCount = computeVisiblePickupBundles(laundry, refs.pickupBundles.length);
    for (let i = 0; i < refs.pickupBundles.length; i++) {
      refs.pickupBundles[i].visible = i < visibleCount;
    }
  }

  // 2. Pencahayaan adaptif siang vs malam + neon "BUKA" + kipas outdoor AC
  const open = laundry?.acceptingOrders === true;
  if (refs.sign) stepLaundrySign(refs.sign, open, dt);
  const lighting = computeLaundryLightingState(hour, open);
  if (refs.interiorLight) {
    refs.interiorLight.intensity = lighting.interiorIntensity;
  }
  for (let i = 0; i < refs.pendantMats.length; i++) {
    refs.pendantMats[i].emissiveIntensity = lighting.pendantEmissiveIntensity;
  }
  if (refs.openSignMat) {
    refs.openSignMat.visible = open;
    refs.openSignMat.emissiveIntensity = lighting.openSignEmissiveIntensity;
  }
  if (refs.outdoorAcFan && lighting.outdoorAcFanSpeed > 0) {
    refs.outdoorAcFan.rotation.x += dt * lighting.outdoorAcFanSpeed;
  }

  // 3. Uap setrika & pengering pooled (zero-allocation)
  if (refs.steamPuffs.length > 0) {
    let anyDrying = false;
    let anyActiveOrder = false;
    if (laundry) {
      for (let i = 0; i < laundry.machines.length; i++) {
        const s = laundry.machines[i].status;
        if (s === 'drying') anyDrying = true;
        if (s !== 'idle') anyActiveOrder = true;
      }
      if (!anyActiveOrder && laundry.customers.length > 0) anyActiveOrder = true;
    }
    const ironSteamActive = lighting.outdoorAcFanSpeed > 0 && (anyActiveOrder || Boolean(laundry?.held));
    for (let i = 0; i < refs.steamPuffs.length; i++) {
      const p = refs.steamPuffs[i];
      const active =
        p.kind === 'dryer'
          ? p.machineIndex !== undefined
            ? laundry?.machines[p.machineIndex]?.status === 'drying'
            : anyDrying
          : ironSteamActive;
      p.mesh.visible = active;
      if (!active) continue;
      const t = (elapsed * 0.55 + p.phase) % 1;
      p.mesh.position.set(
        p.baseX + Math.sin(elapsed * 2.1 + p.phase * 6.28) * 0.04,
        p.baseY + t * 0.52,
        p.baseZ
      );
      const sc = 0.65 + t * 0.85;
      p.mesh.scale.set(sc, sc, 1);
      p.material.opacity = Math.sin(t * Math.PI) * 0.36;
    }
  }
}
