import type { GameState } from '../../types.ts';
import { getCurrentPlayerLevel } from '../../story/story.ts';

export const projects = [
  { level: 3, price: 50000, title: 'Jalan dan trotoar', description: 'Marka tepi jalan dan pola paving di depan kos.' },
  { level: 10, price: 175000, title: 'Lampu kampung', description: 'Cahaya jalan lebih hangat dan umbul-umbul di tiang lampu.' },
  { level: 20, price: 350000, title: 'Gapura Pasar RT 04', description: 'Rangkaian panji warna-warni menyambut pengunjung di gerbang barat.' },
  { level: 30, price: 550000, title: 'Dermaga wisata', description: 'Motif anyaman biru dan emas di kedua tepi jalur memancing.' },
  { level: 40, price: 800000, title: 'Pesta kampung', description: 'Bendera pesta membentang di sepanjang kabel depan kos.' },
] as const;

export function villageProgress(st: GameState) {
  const level = getCurrentPlayerLevel(st);
  const index = projects.findIndex(p => level < p.level);
  const unlocked = index < 0 ? projects.length : index;
  // A contribution only advances the next project, never the entire chain.
  const early = !!projects[unlocked] && st.villageFundedLevel === projects[unlocked].level;
  const stage = unlocked + Number(early);
  return { level, stage, early, next: projects[stage], canFund: !early && level >= 2 && stage < projects.length };
}

export function fundProject(st: GameState, target: number) {
  const { next, canFund } = villageProgress(st);
  if (!canFund || !next || target !== next.level || !Number.isFinite(st.money) || st.money < next.price) return;
  st.money -= next.price;
  st.villageFundedLevel = target;
  return next;
}
