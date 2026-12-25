// C-21 & C-22: kepribadian & rutinitas penghuni berdasarkan profesi dan waktu.
// - C-21: sifat (rapi/jorok/berisik/pelit/ramah) memberi efek nyata pada loyalitas,
//   jadwal harian, sosial, & drama.
// - C-22: arketipe/profesi (mahasiswa, karyawan, gamer, WFH, dll.) punya jam bangun,
//   berangkat, pulang, tidur, & peluang aktivitas yang berbeda.
// Murni tanpa DOM/Three.js; nilai default netral bila sifat/arketipe belum ada (save lama).

import type { GameState, TenantArchetype, TenantData, TenantTrait } from '../../types.ts';
import { TRAIT_LABELS } from '../../story/traits.ts';

export interface TraitBehaviorProfile {
  readonly id: TenantTrait;
  readonly label: string;
  readonly color: string;
  readonly loyaltyModifier: number;
  /** Tambahan peluang interaksi sosial ramah (0..1). */
  readonly socialBias: number;
  /** Bias aktivitas halaman (+ lebih sering di halaman, − lebih sering di kamar). */
  readonly yardBias: number;
  /** Ringkasan perilaku untuk UI. */
  readonly note: string;
}

export const TRAIT_BEHAVIOR: Readonly<Record<TenantTrait, TraitBehaviorProfile>> = {
  rapi: {
    id: 'rapi',
    label: TRAIT_LABELS.rapi.label,
    color: TRAIT_LABELS.rapi.color,
    loyaltyModifier: 2,
    socialBias: 0,
    yardBias: -0.04,
    note: 'Menjaga kamar & halaman rapi, lebih suka beres-beres di kamar.',
  },
  jorok: {
    id: 'jorok',
    label: TRAIT_LABELS.jorok.label,
    color: TRAIT_LABELS.jorok.color,
    loyaltyModifier: -2,
    socialBias: 0,
    yardBias: 0.08,
    note: 'Sering menunda bersih-bersih & betah nongkrong di halaman.',
  },
  berisik: {
    id: 'berisik',
    label: TRAIT_LABELS.berisik.label,
    color: TRAIT_LABELS.berisik.color,
    loyaltyModifier: -2,
    socialBias: 0.04,
    yardBias: 0.06,
    note: 'Sering ngobrol & keluar malam, gampang memicu drama suara.',
  },
  pelit: {
    id: 'pelit',
    label: TRAIT_LABELS.pelit.label,
    color: TRAIT_LABELS.pelit.color,
    loyaltyModifier: -5,
    socialBias: -0.04,
    yardBias: -0.03,
    note: 'Paling sensitif pada kenaikan sewa & lebih hemat biaya.',
  },
  ramah: {
    id: 'ramah',
    label: TRAIT_LABELS.ramah.label,
    color: TRAIT_LABELS.ramah.color,
    loyaltyModifier: 5,
    socialBias: 0.08,
    yardBias: 0.05,
    note: 'Suka menyapa & membantu; makin setia bila diperlakukan hangat.',
  },
};

export function getTraitBehavior(trait?: TenantTrait): TraitBehaviorProfile {
  return TRAIT_BEHAVIOR[trait ?? 'ramah'];
}

/** Tambahan loyalitas dari sifat; 0 bila sifat belum tercatat (save lama/tes lama). */
export function getTraitLoyaltyModifier(trait?: TenantTrait): number {
  return trait ? TRAIT_BEHAVIOR[trait].loyaltyModifier : 0;
}

export function getTraitBehaviorNote(trait?: TenantTrait): string {
  return TRAIT_BEHAVIOR[trait ?? 'ramah'].note;
}

// ── C-22: rutinitas profesi ──────────────────────────────────────────────────

export interface TenantRoutineProfile {
  readonly archetype: TenantArchetype;
  readonly label: string;
  readonly wakeHour: number;
  readonly sleepHour: number;
  readonly departHour: number;
  readonly returnHour: number;
  readonly outChance: number;
  readonly shopChance: number;
  readonly benchChance: number;
  readonly chatChance: number;
  readonly routineLabel: string;
  readonly note: string;
}

interface BaseRoutine {
  readonly label: string;
  readonly wake: readonly [number, number];
  readonly sleep: readonly [number, number];
  readonly depart: readonly [number, number];
  readonly returnRange: readonly [number, number];
  readonly outChance: number;
  readonly shopChance: number;
  readonly benchChance: number;
  readonly chatChance: number;
  readonly routineLabel: string;
  readonly note: string;
}

const ARCHETYPE_ROUTINE_BASES: Readonly<Record<TenantArchetype, BaseRoutine>> = {
  mahasiswa: {
    label: 'Mahasiswa',
    wake: [6.4, 8.0],
    sleep: [21.5, 22.3],
    depart: [7.5, 10.0],
    returnRange: [13.5, 16.0],
    outChance: 0.38,
    shopChance: 0.18,
    benchChance: 0.36,
    chatChance: 0.54,
    routineLabel: 'Kuliah pagi–siang, pulang sore, belajar malam di kamar',
    note: 'Jadwal kuliah membuat kamar sepi pagi–siang dan ramai lagi sore.',
  },
  karyawan: {
    label: 'Karyawan',
    wake: [5.9, 6.8],
    sleep: [21.1, 21.9],
    depart: [6.75, 8.25],
    returnRange: [16.0, 18.25],
    outChance: 0.46,
    shopChance: 0.14,
    benchChance: 0.34,
    chatChance: 0.58,
    routineLabel: 'Berangkat kerja pagi, pulang sore, ngobrol di halaman malam',
    note: 'Karyawan bangun paling pagi dan pulang sore; halaman ramai menjelang malam.',
  },
  gamer: {
    label: 'Gamer',
    wake: [8.1, 9.6],
    sleep: [22.2, 23.2],
    depart: [12.5, 15.0],
    returnRange: [17.0, 19.5],
    outChance: 0.16,
    shopChance: 0.22,
    benchChance: 0.3,
    chatChance: 0.4,
    routineLabel: 'Begadang malam, bangun siang, jarang keluar kamar',
    note: 'Gamer lebih sering di kamar siang–malam dan tidur paling malam.',
  },
  anak_rantau: {
    label: 'Anak Rantau',
    wake: [6.3, 7.6],
    sleep: [21.3, 22.1],
    depart: [7.0, 9.0],
    returnRange: [15.0, 18.0],
    outChance: 0.42,
    shopChance: 0.16,
    benchChance: 0.36,
    chatChance: 0.52,
    routineLabel: 'Kerja/part-time pagi, pulang sore, berkumpul di halaman',
    note: 'Anak rantau sibuk di luar pagi–sore dan mencari suasana hangat di kos.',
  },
  kreator: {
    label: 'Kreator',
    wake: [7.2, 8.8],
    sleep: [22.0, 23.0],
    depart: [10.0, 12.5],
    returnRange: [15.0, 17.5],
    outChance: 0.28,
    shopChance: 0.2,
    benchChance: 0.38,
    chatChance: 0.5,
    routineLabel: 'Syuting/konten siang, nongkrong sore, begadang editing',
    note: 'Kreator banyak di kamar/luar untuk konten dan akrab di halaman sore.',
  },
  desainer: {
    label: 'Desainer',
    wake: [7.0, 8.5],
    sleep: [21.8, 22.6],
    depart: [9.0, 11.0],
    returnRange: [15.5, 17.5],
    outChance: 0.3,
    shopChance: 0.18,
    benchChance: 0.38,
    chatChance: 0.5,
    routineLabel: 'Kerja kreatif siang, istirahat di halaman sore',
    note: 'Desainer fleksibel; sering istirahat di kursi taman sambil ngobrol.',
  },
  wfh: {
    label: 'WFH',
    wake: [6.6, 7.6],
    sleep: [21.4, 22.2],
    depart: [11.5, 13.5],
    returnRange: [15.0, 16.5],
    outChance: 0.12,
    shopChance: 0.1,
    benchChance: 0.42,
    chatChance: 0.6,
    routineLabel: 'Kerja dari kamar, jarang keluar, sering ngobrol di halaman',
    note: 'WFH hampir selalu di kamar; sesekali keluar untuk makan & ngobrol.',
  },
};

function nameHash(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function pickInRange(hash: number, salt: number, min: number, max: number): number {
  const unit = ((hash + salt * 7919) % 1000) / 1000;
  return Math.round((min + unit * (max - min)) * 100) / 100;
}

function clampChance(value: number): number {
  return Math.max(0.05, Math.min(0.96, Math.round(value * 100) / 100));
}

/** Profil rutinitas penghuni dari profesi + bias sifat (deterministik dari nama). */
export function getTenantRoutineProfile(
  tenant: Pick<TenantData, 'name' | 'archetype' | 'trait'>
): TenantRoutineProfile {
  const archetype = tenant.archetype ?? 'mahasiswa';
  const base = ARCHETYPE_ROUTINE_BASES[archetype] ?? ARCHETYPE_ROUTINE_BASES.mahasiswa;
  const trait = tenant.trait ? TRAIT_BEHAVIOR[tenant.trait] : null;
  const hash = nameHash(tenant.name || 'penghuni');
  const bias = trait ? trait.yardBias : 0;
  return {
    archetype,
    label: base.label,
    wakeHour: pickInRange(hash, 1, base.wake[0], base.wake[1]),
    sleepHour: pickInRange(hash, 2, base.sleep[0], base.sleep[1]),
    departHour: pickInRange(hash, 3, base.depart[0], base.depart[1]),
    returnHour: pickInRange(hash, 4, base.returnRange[0], base.returnRange[1]),
    outChance: clampChance(base.outChance + bias * 0.35),
    shopChance: clampChance(base.shopChance + bias * 0.25),
    benchChance: clampChance(base.benchChance + bias),
    chatChance: clampChance(base.chatChance + bias + (trait ? trait.socialBias : 0)),
    routineLabel: base.routineLabel,
    note: base.note,
  };
}

function formatHour(hour: number): string {
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  return `${String(h).padStart(2, '0')}.${String(m).padStart(2, '0')}`;
}

/** Teks rutinitas harian penghuni untuk modal/HP (jam bangun, keluar, pulang, tidur). */
export function describeTenantRoutine(
  tenant: Pick<TenantData, 'name' | 'archetype' | 'trait'>
): string {
  const rp = getTenantRoutineProfile(tenant);
  return `🕒 Rutinitas ${rp.label}: bangun ${formatHour(rp.wakeHour)} · keluar ${formatHour(rp.departHour)}–${formatHour(rp.returnHour)} · tidur ${formatHour(rp.sleepHour)} — ${rp.routineLabel}.`;
}

// ── C-21/22: audit kepribadian & rutinitas ──────────────────────────────────

export interface TenantPersonalityRow {
  readonly roomId: number;
  readonly tenantName: string;
  readonly trait: TenantTrait;
  readonly traitLabel: string;
  readonly archetypeLabel: string;
  readonly routineLabel: string;
  readonly routineText: string;
  readonly behaviorNote: string;
  readonly loyaltyModifier: number;
}

export interface TenantPersonalityAudit {
  readonly tenantCount: number;
  readonly rows: readonly TenantPersonalityRow[];
  readonly traitCounts: Readonly<Record<TenantTrait, number>>;
  readonly routineTypes: number;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/** C-21/C-22: evaluasi kepribadian & rutinitas profesi seluruh penghuni aktif. */
export function evaluateTenantPersonality(state: GameState): TenantPersonalityAudit {
  const traitCounts: Record<TenantTrait, number> = {
    rapi: 0,
    jorok: 0,
    berisik: 0,
    pelit: 0,
    ramah: 0,
  };
  const rows: TenantPersonalityRow[] = [];
  const routines = new Set<string>();
  for (const room of state.rooms ?? []) {
    const t = room.tenant;
    if (!t) continue;
    const trait: TenantTrait = t.trait ?? 'ramah';
    traitCounts[trait] += 1;
    const behavior = TRAIT_BEHAVIOR[trait];
    const routine = getTenantRoutineProfile(t);
    routines.add(routine.archetype);
    rows.push({
      roomId: room.id,
      tenantName: t.name,
      trait,
      traitLabel: behavior.label,
      archetypeLabel: routine.label,
      routineLabel: routine.archetype,
      routineText: `bangun ${formatHour(routine.wakeHour)} · keluar ${formatHour(routine.departHour)}–${formatHour(routine.returnHour)} · tidur ${formatHour(routine.sleepHour)}`,
      behaviorNote: behavior.note,
      loyaltyModifier: behavior.loyaltyModifier,
    });
  }
  const traitText = (Object.keys(traitCounts) as TenantTrait[])
    .filter((id) => traitCounts[id] > 0)
    .map((id) => `${TRAIT_BEHAVIOR[id].label} ${traitCounts[id]}`)
    .join(' · ');
  const summary =
    rows.length === 0
      ? 'Belum ada penghuni — kepribadian & rutinitas profesi muncul setelah kamar terisi.'
      : `${rows.length} penghuni · sifat: ${traitText} · ${routines.size} rutinitas profesi aktif (jam bangun, keluar, pulang, tidur mengikuti profesi & sifat).`;
  const advice =
    rows.length === 0
      ? 'Isi kamar dulu untuk melihat pengaruh kepribadian terhadap loyalitas, jadwal harian, & drama.'
      : 'Kepribadian memengaruhi loyalitas, jadwal harian, sosial, & drama — perhatikan sifat penghuni sebelum menaikkan tarif atau menegur keras.';
  return {
    tenantCount: rows.length,
    rows,
    traitCounts,
    routineTypes: routines.size,
    summary,
    advice,
    key: `persona:${state.day}:${rows.length}:${(Object.keys(traitCounts) as TenantTrait[])
      .map((id) => traitCounts[id])
      .join(',')}:${routines.size}`,
  };
}
