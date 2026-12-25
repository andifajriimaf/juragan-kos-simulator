// Aturan pemicu drama antar-penghuni (P4-25, P4-26, P4-27).
//
// P4-25: jenis drama yang sama tidak boleh muncul berulang dalam waktu dekat
// (riwayat jenis disimpan di save, jeda 12 hari per jenis).
// P4-26: peluang dasar diturunkan 65% → 45% setelah masa jeda 2 hari, dan dibatasi
// maksimal 65% walau kos sangat ramai (dulu selalu 65% datar).
// P4-27: peluang & pilihan jenis drama mengikuti kepribadian penghuni (sifat `berisik`,
// `jorok`) dan hubungan tetangga (harmoni vs bentrok dari `neighborChemistry`).
// Pure logic: tanpa DOM/Three.js, semua masukan parameter.

import type { GameState, RoomState } from '../../types.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { evaluateAllNeighborPairs } from './neighborChemistry.ts';

export type DramaKindId =
  | 'musik_malam'
  | 'rebutan_kamar_mandi'
  | 'parkir_motor'
  | 'teras_berantakan'
  | 'jemuran_hilang'
  | 'masak_bareng'
  | 'piring_numpuk'
  | 'antre_jemuran';

export const DRAMA_KINDS: readonly DramaKindId[] = [
  'musik_malam',
  'rebutan_kamar_mandi',
  'parkir_motor',
  'teras_berantakan',
  'jemuran_hilang',
  'masak_bareng',
  'piring_numpuk',
  'antre_jemuran',
];

/** Peluang dasar drama setelah masa jeda (dulu 0.65 datar). */
export const DRAMA_BASE_CHANCE = 0.45;
/** Batas atas peluang walau kos ramai & banyak gesekan. */
export const DRAMA_MAX_CHANCE = 0.65;
/** Jeda minimal antar-drama (hari). */
export const DRAMA_MIN_GAP_DAYS = 2;
/** Jeda agar jenis drama yang sama tidak muncul berulang (hari). */
export const DRAMA_REPEAT_GAP_DAYS = 12;
/** Berapa riwayat jenis drama yang disimpan di save. */
export const DRAMA_HISTORY_LIMIT = 8;

/** Type guard agar riwayat drama lama/asing di save tidak merusak tipe. */
function isDramaKind(value: string): value is DramaKindId {
  for (const kind of DRAMA_KINDS) {
    if (kind === value) return true;
  }
  return false;
}

export interface RecentDrama {
  kind: DramaKindId;
  day: number;
}

function roomsWithTenant(rooms: readonly RoomState[]): RoomState[] {
  return rooms.filter((r) => r.tenant !== null);
}

/**
 * Peluang drama muncul hari ini (P4-26 & P4-27).
 * Gesekan tetangga & sifat berisik menaikkan peluang; harmoni menurunkannya.
 */
export function computeDramaChance(state: Pick<GameState, 'rooms'>): number {
  const tenants = roomsWithTenant(state.rooms);
  if (tenants.length < 2) return 0;

  let chance = DRAMA_BASE_CHANCE;

  const pairs = evaluateAllNeighborPairs(state.rooms);
  const clashes = pairs.filter((p) => p.kind === 'clash').length;
  const harmonies = pairs.filter((p) => p.kind === 'harmony').length;
  chance += Math.min(0.12, clashes * 0.04);
  chance -= Math.min(0.09, harmonies * 0.03);

  const noisy = tenants.filter((r) => r.tenant?.trait === 'berisik').length;
  const messy = tenants.filter((r) => r.tenant?.trait === 'jorok').length;
  chance += Math.min(0.06, noisy * 0.03);
  chance += Math.min(0.04, messy * 0.02);

  // Makin banyak orang, makin besar kemungkinan bersinggungan (tetap dibatasi).
  if (tenants.length >= 6) chance += 0.02;
  if (tenants.length >= 10) chance += 0.03;

  return Math.max(0.15, Math.min(DRAMA_MAX_CHANCE, chance));
}

/** Riwayat jenis drama terakhir (disimpan di `story.recentDramaKinds`). */
export function getRecentDramaKinds(state: GameState): RecentDrama[] {
  const sp = ensureStoryProgress(state);
  const raw = (sp.recentDramaKinds ??= []);
  const out: RecentDrama[] = [];
  for (const entry of raw) {
    if (!isDramaKind(entry.kind)) continue;
    out.push({ kind: entry.kind, day: entry.day });
  }
  return out;
}

/** Jenis drama yang masih dalam masa jeda (tidak boleh dipilih lagi). */
export function blockedDramaKinds(state: GameState): DramaKindId[] {
  const blocked: DramaKindId[] = [];
  const today = state.day ?? 1;
  for (const entry of getRecentDramaKinds(state)) {
    if (today - entry.day < DRAMA_REPEAT_GAP_DAYS) blocked.push(entry.kind);
  }
  return blocked;
}

/** Catat jenis drama yang baru muncul agar tidak berulang dalam waktu dekat (P4-25). */
export function recordDramaKind(state: GameState, kind: DramaKindId): void {
  const sp = ensureStoryProgress(state);
  const history = (sp.recentDramaKinds ??= []);
  history.push({ kind, day: state.day ?? 1 });
  if (history.length > DRAMA_HISTORY_LIMIT) {
    history.splice(0, history.length - DRAMA_HISTORY_LIMIT);
  }
}

/**
 * Bobot preferensi jenis drama untuk sepasang penghuni (P4-27):
 * sifat jorok → teras berantakan, sifat berisik / pasangan bentrok → musik malam,
 * pasangan harmoni → acara masak bareng yang positif.
 */
export function weightDramaKind(
  kind: DramaKindId,
  tenants: readonly (RoomState['tenant'])[],
  relation: 'harmony' | 'clash' | 'neutral'
): number {
  const traits = tenants.map((t) => t?.trait);
  const noisy = traits.includes('berisik');
  const messy = traits.includes('jorok');
  let weight = 1;
  switch (kind) {
    case 'musik_malam':
      if (noisy) weight += 1.4;
      if (relation === 'clash') weight += 1;
      break;
    case 'teras_berantakan':
      if (messy) weight += 1.2;
      if (relation === 'clash') weight += 0.4;
      break;
    case 'jemuran_hilang':
      if (relation === 'clash') weight += 0.6;
      break;
    case 'masak_bareng':
      if (relation === 'harmony') weight += 1.5;
      if (noisy || messy) weight *= 0.6;
      break;
    case 'parkir_motor':
      if (noisy) weight += 0.8;
      if (relation === 'clash') weight += 0.9;
      if (traits.includes('rapi')) weight += 0.4;
      break;
    case 'piring_numpuk':
      if (messy) weight += 1.1;
      if (traits.includes('rapi')) weight += 0.6;
      if (relation === 'clash') weight += 0.3;
      break;
    case 'antre_jemuran':
      if (messy) weight += 0.5;
      if (traits.includes('rapi')) weight += 0.7;
      if (relation === 'clash') weight += 0.5;
      break;
    case 'rebutan_kamar_mandi':
      if (relation === 'clash') weight += 0.9;
      if (noisy) weight += 0.4;
      if (traits.includes('rapi')) weight += 0.3;
      break;
  }
  return Math.max(0.2, weight);
}

/** Pilih jenis drama dari daftar yang belum terblokir, memakai bobot kepribadian/hubungan. */
export function pickDramaKind(
  state: GameState,
  tenants: readonly RoomState['tenant'][],
  relation: 'harmony' | 'clash' | 'neutral',
  random: () => number = Math.random
): DramaKindId | null {
  const blocked = blockedDramaKinds(state);
  const pool = DRAMA_KINDS.filter((k) => !blocked.includes(k));
  if (pool.length === 0) return null;

  const weights = pool.map((kind) => ({ kind, weight: weightDramaKind(kind, tenants, relation) }));
  const total = weights.reduce((sum, w) => sum + w.weight, 0);
  let roll = random() * total;
  for (const item of weights) {
    roll -= item.weight;
    if (roll <= 0) return item.kind;
  }
  return weights[weights.length - 1]?.kind ?? pool[0];
}

/** Hubungan dua kamar untuk bobot drama. */
export function relationBetween(state: GameState, roomAId: number, roomBId: number): 'harmony' | 'clash' | 'neutral' {
  const pair = evaluateAllNeighborPairs(state.rooms).find(
    (p) =>
      (p.roomAId === roomAId && p.roomBId === roomBId) ||
      (p.roomAId === roomBId && p.roomBId === roomAId)
  );
  if (!pair) return 'neutral';
  return pair.kind === 'harmony' ? 'harmony' : 'clash';
}

/** Drama hanya boleh muncul setelah jeda minimal & belum ada drama aktif. */
export function canTriggerDrama(state: GameState): boolean {
  if (state.activeDrama && !state.activeDrama.resolved) return false;
  if (roomsWithTenant(state.rooms).length < 2) return false;
  const gap = (state.day ?? 1) - (state.lastDramaDay ?? 0);
  return gap >= DRAMA_MIN_GAP_DAYS;
}
