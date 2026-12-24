// Emblem "Tingkat Kos" di atas plang gerbang: 5 bintang yang menyala bertahap
// mengikuti upgrade kos (rapi/dicat -> Fasad Mewah -> Blok B -> Lt.2 Blok B ->
// Lift/Laundry Premium). Tiap tingkat punya warna aksen berbeda supaya kelas kos
// langsung terbaca dari gerbang.

import * as THREE from 'three';

export const MAX_KOS_UPGRADE_TIER = 5;
export const EMBLEM_X = 0;
export const EMBLEM_Y = 3.36;
export const EMBLEM_Z = 5.9;

const STAR_COUNT = MAX_KOS_UPGRADE_TIER;
const STAR_SPACING = 0.28;
const STAR_RADIUS = 0.075;

export interface KosUpgradeTierStateLike {
  readonly upgrades?: Readonly<Partial<Record<string, boolean | undefined>>>;
  readonly kosTheme?: string;
  readonly exteriorPaint?: string;
}

export interface KosUpgradeTierLook {
  readonly level: number;
  readonly label: string;
  readonly stars: number;
  readonly accentHex: number;
  readonly emissiveHex: number;
}

const TIER_LOOKS: readonly KosUpgradeTierLook[] = [
  { level: 0, label: 'Kos Rintisan', stars: 0, accentHex: 0x94a3b8, emissiveHex: 0x64748b },
  { level: 1, label: 'Kos Rapi', stars: 1, accentHex: 0x22c55e, emissiveHex: 0x16a34a },
  { level: 2, label: 'Kos Nyaman', stars: 2, accentHex: 0x38bdf8, emissiveHex: 0x0284c7 },
  { level: 3, label: 'Kos Megah', stars: 3, accentHex: 0xa855f7, emissiveHex: 0x7e22ce },
  { level: 4, label: 'Kos Berkelas', stars: 4, accentHex: 0xf59e0b, emissiveHex: 0xd97706 },
  { level: 5, label: 'Kos Sultan', stars: 5, accentHex: 0xfde047, emissiveHex: 0xfacc15 },
];

export const KOS_UPGRADE_TIER_LOOKS: readonly KosUpgradeTierLook[] = TIER_LOOKS;

/** Hitung berapa milestone upgrade kos yang sudah tercapai (0..5). */
export function countKosUpgradeMilestones(state: KosUpgradeTierStateLike): number {
  const u = state.upgrades ?? {};
  const themed = typeof state.kosTheme === 'string' && state.kosTheme !== '' && state.kosTheme !== 'klasik';
  const painted = typeof state.exteriorPaint === 'string' && state.exteriorPaint !== '' && state.exteriorPaint !== 'default';
  const cleanedUp = themed || painted || Boolean(u.fasad_mewah);
  const hasFloor2 = Boolean(u.lantai_2);
  let count = 0;
  if (cleanedUp || hasFloor2) count += 1; // 1. mulai berkembang (cat/tema atau Lantai 2)
  if (cleanedUp && hasFloor2) count += 1; // 2. rapi & bertingkat
  if (u.fasad_mewah) count += 1; // 3. Renovasi Fasad Mewah
  if (u.lahan_baru) count += 1; // 4. Blok B dibeli
  if (u.blok_b_lantai_2 || u.lift || u.laundry_mewah) count += 1; // 5. kelas Sultan
  return Math.min(MAX_KOS_UPGRADE_TIER, count);
}

/** Tampilan tingkat kos untuk emblem gerbang (warna aksen & jumlah bintang). */
export function resolveKosUpgradeTier(state: KosUpgradeTierStateLike): KosUpgradeTierLook {
  return TIER_LOOKS[countKosUpgradeMilestones(state)];
}

export interface UpgradeLevelEmblemRefs {
  readonly stars: ReadonlyArray<THREE.Mesh>;
  readonly litMat: THREE.MeshStandardMaterial;
  readonly dimMat: THREE.MeshStandardMaterial;
  readonly plateMat: THREE.MeshStandardMaterial;
  lastLevel: number;
}

/** Bangun papan bintang tingkat kos tepat di atas plang gerbang (sekali saja). */
export function buildUpgradeLevelEmblem(parent: THREE.Object3D): UpgradeLevelEmblemRefs {
  const plateMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.42, metalness: 0.5 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.3, metalness: 0.8 });
  const litMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: 0x0f172a,
    emissiveIntensity: 0.4,
    roughness: 0.28,
    metalness: 0.65,
  });
  const dimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.25 });

  const plate = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.26, 0.05), plateMat);
  plate.position.set(EMBLEM_X, EMBLEM_Y, EMBLEM_Z);
  plate.castShadow = false;
  plate.receiveShadow = false;
  parent.add(plate);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.022, 0.056), trimMat);
  trim.position.set(EMBLEM_X, EMBLEM_Y - 0.11, EMBLEM_Z);
  parent.add(trim);

  for (const mx of [-0.78, 0.78]) {
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.05), trimMat);
    rod.position.set(EMBLEM_X + mx, EMBLEM_Y - 0.16, EMBLEM_Z);
    parent.add(rod);
  }

  const starGeo = new THREE.OctahedronGeometry(STAR_RADIUS, 0);
  const stars: THREE.Mesh[] = [];
  for (let i = 0; i < STAR_COUNT; i++) {
    const star = new THREE.Mesh(starGeo, dimMat);
    star.position.set(EMBLEM_X + (i - (STAR_COUNT - 1) / 2) * STAR_SPACING, EMBLEM_Y, EMBLEM_Z);
    star.scale.set(1, 1.22, 0.92);
    star.castShadow = false;
    star.receiveShadow = false;
    parent.add(star);
    stars.push(star);
  }
  return { stars, litMat, dimMat, plateMat, lastLevel: -1 };
}

/** Nyalakan bintang sesuai tingkat kos; hanya menulis material saat level berubah. */
export function syncUpgradeLevelEmblem(
  emblem: UpgradeLevelEmblemRefs,
  state: KosUpgradeTierStateLike
): KosUpgradeTierLook {
  const tier = resolveKosUpgradeTier(state);
  if (emblem.lastLevel === tier.level) return tier;
  emblem.lastLevel = tier.level;
  for (let i = 0; i < emblem.stars.length; i++) {
    emblem.stars[i].material = i < tier.stars ? emblem.litMat : emblem.dimMat;
  }
  emblem.litMat.color.setHex(tier.accentHex);
  emblem.litMat.emissive.setHex(tier.emissiveHex);
  emblem.litMat.emissiveIntensity = tier.level >= 4 ? 1.05 : 0.85;
  return tier;
}
