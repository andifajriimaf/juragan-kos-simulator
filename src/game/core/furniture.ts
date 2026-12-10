import type { FurnitureType } from '../../types';

export const ALL_FURNITURE_TYPES: FurnitureType[] = [
  'kasur',
  'kasur_mewah',
  'kipas',
  'meja',
  'meja_bagus',
  'lemari',
  'ac',
  'karpet',
  'tanaman',
  'poster',
  'kloset',
  'shower',
  'wastafel',
];

export function createEmptyFurniture(hasBasicBed = false): Record<FurnitureType, boolean> {
  return {
    kasur: hasBasicBed,
    kasur_mewah: false,
    kipas: false,
    meja: false,
    meja_bagus: false,
    lemari: false,
    ac: false,
    karpet: false,
    tanaman: false,
    poster: false,
    kloset: false,
    shower: false,
    wastafel: false,
  };
}

export function createEmptyInventory(): Record<FurnitureType, number> {
  return {
    kasur: 0,
    kasur_mewah: 0,
    kipas: 0,
    meja: 0,
    meja_bagus: 0,
    lemari: 0,
    ac: 0,
    karpet: 0,
    tanaman: 0,
    poster: 0,
    kloset: 0,
    shower: 0,
    wastafel: 0,
  };
}

/** Accepts both the old array-of-owned-furniture save format and the current record format. */
export function migrateFurniture(raw: unknown): Record<FurnitureType, boolean> {
  const base = createEmptyFurniture(false);
  if (Array.isArray(raw)) {
    for (const k of raw) {
      if (k in base) base[k as FurnitureType] = true;
    }
  } else if (raw && typeof raw === 'object') {
    for (const k of ALL_FURNITURE_TYPES) {
      base[k] = Boolean((raw as Record<string, unknown>)[k]);
    }
  }
  return base;
}
