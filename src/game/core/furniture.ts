import type { FurniturePlacement, FurnitureType } from '../../types';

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

export function normalizeFurniturePos(raw: unknown): Partial<Record<FurnitureType, FurniturePlacement>> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Partial<Record<FurnitureType, FurniturePlacement>> = {};
  let has = false;
  for (const k of ALL_FURNITURE_TYPES) {
    const v = (raw as Record<string, unknown>)[k];
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
    const p = v as Record<string, unknown>;
    const dx = Number(p.dx);
    const dz = Number(p.dz);
    const ry = Number(p.ry);
    if (!Number.isFinite(dx) || !Number.isFinite(dz) || !Number.isFinite(ry)) continue;
    // clamp to keep inside room bounds (generous)
    out[k] = {
      dx: Math.max(-2.5, Math.min(2.5, dx)),
      dz: Math.max(-3.5, Math.min(3.5, dz)),
      ry: Math.max(-Math.PI, Math.min(Math.PI, ry)),
    };
    has = true;
  }
  return has ? out : undefined;
}
