// Milestone perkembangan kos disimpan terpisah dari tampilan gerbang.
export const MAX_KOS_UPGRADE_TIER = 5;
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
