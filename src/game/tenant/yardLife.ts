import type { GameState, TenantData } from '../../types.ts';

/** Keep at most one new yard pile per morning, even at full occupancy. */
export function yardLitterChance(st: GameState) {
  let chance = 0.16;
  for (const { tenant } of st.rooms) {
    if (!tenant) continue;
    chance += tenant.trait === 'rapi' ? 0.025 : tenant.trait === 'jorok' ? 0.09 : 0.055;
    if (tenant.lastBuDewiDay === st.day - 1) chance += 0.04;
  }
  return Math.min(0.72, chance) * (st.weather === 'rain' ? 0.7 : 1);
}

export function roomLitterChance(t: TenantData) {
  const scale = t.trait === 'rapi' ? 0.45 : t.trait === 'jorok' ? 0.8 : 0.65;
  return Math.min(0.85, Math.max(0, (t.messiness ?? 0) * scale));
}

export function renovationLine(st: GameState, index: number) {
  const room = st.rooms[index];
  const t = room?.tenant;
  const work = t?.recentRenovation;
  if (!t || !work || work.day > st.day || st.day - work.day > 1) return;
  if (work.paint && room.wallPaint === work.paint) {
    return t.preferredPaint === work.paint ? 'Catnya pas banget sama warna favorit saya!'
      : 'Warna baru bikin kamar saya terasa beda.';
  }
  if (work.furniture && room.furniture[work.furniture]) {
    return t.preferredFurniture?.includes(work.furniture) ? 'Perabot yang saya suka sudah terpasang. Makasih!'
      : 'Saya sudah lihat perabot baru di kamar.';
  }
}
