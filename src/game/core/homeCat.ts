import type { GameState } from '../../types.ts';

export const catGoods = {
  bed: { label: 'Kasur empuk', price: 75000 },
  bowl: { label: 'Mangkuk makan', price: 25000 },
} as const;

export type CatGood = keyof typeof catGoods;

export function catRoutine(hour: number) {
  if (hour >= 16 && hour < 18) return 'yard';
  if (hour >= 6 && hour < 11) return 'door';
  if (hour >= 11 && hour < 16) return 'sofa';
  return 'bed';
}

export function normalizeHomeCat(st: GameState) {
  if (!st.hasPetCat || !Number.isSafeInteger(st.catFedDay) || (st.catFedDay ?? 0) < 1 ||
      (st.catFedDay ?? 0) > st.day) delete st.catFedDay;
  if (st.catBed !== true) delete st.catBed;
  if (st.catBowl !== true) delete st.catBowl;
}

export function buyCatGood(st: GameState, kind: CatGood): boolean {
  const key = kind === 'bed' ? 'catBed' : 'catBowl';
  const price = catGoods[kind].price;
  if (!st.hasPetCat || st[key] || !(st.money >= price)) return false;
  st.money -= price;
  st[key] = true;
  return true;
}

export function feedHomeCat(st: GameState): boolean {
  if (!st.hasPetCat || st.catFedDay === st.day) return false;
  st.catFedDay = st.day;
  return true;
}
