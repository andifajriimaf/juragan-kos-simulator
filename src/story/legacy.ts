import type { EndgameGoalId, GameState } from '../types.ts';
import { ensureStoryProgress, MAX_STORY_LEVEL } from './story.ts';

export const paths = [
  { id: 'home', title: 'Rumah kedua', goals: ['legend_side_stories', 'legend_hearts', 'legend_tenants_100', 'legend_mewah_rooms'],
    thanks: '“Kalau nanti aku pulang ke sini, kursi di teras masih boleh kupakai, kan?” — Anak kos' },
  { id: 'village', title: 'Bakti kampung', goals: ['legend_service_30', 'legend_reputation_100', 'legend_accreditation_4', 'legend_community_project'],
    thanks: '“Sekarang kalau ada warga baru yang butuh bantuan, mereka tahu harus mengetuk pintu siapa.” — Pak RT Hendra' },
  { id: 'business', title: 'Usaha keluarga', goals: ['legend_income_150', 'legend_laundry_3000', 'legend_income_500', 'legend_branch_2'],
    thanks: '“Dulu kita sibuk menghitung pelanggan. Sekarang kita bisa ikut membuka jalan buat usaha tetangga.” — Bu Dewi' },
] satisfies { id: string; title: string; goals: EndgameGoalId[]; thanks: string }[];

export function areAllChaptersClaimed(state: GameState): boolean {
  const ids = new Set(ensureStoryProgress(state).claimedChapters);
  return ids.size >= MAX_STORY_LEVEL && Array.from({ length: MAX_STORY_LEVEL }, (_, i) => i + 1).every(id => ids.has(id));
}

export function selectPath(st: GameState, id: string) {
  const path = paths.find(p => p.id === id);
  if (!path || !areAllChaptersClaimed(st)) return false;
  ensureStoryProgress(st).legacyPath = path.id;
  return true;
}

export function captureFinale(st: GameState) {
  const sp = ensureStoryProgress(st);
  sp.finale ??= { day: st.day, name: st.kosName, served: st.tenantsServed,
    alumni: sp.alumni?.length ?? 0, stories: sp.completedCharacterArcs?.length ?? 0 };
}
