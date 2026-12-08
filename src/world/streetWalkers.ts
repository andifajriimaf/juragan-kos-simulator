import { isFemaleTenantName, pickDynamicTenantGlb } from './tenantModels.ts';

export interface StreetWalkerSpec {
  name: string;
  role: string;
  gender: 'male' | 'female';
  shirt: number;
  tint: number;
  glb: string;
  glbHeight: number;
}

/**
 * Single source of truth for the 10 rotating sidewalk neighborhood NPCs
 * used by both KosWorld (3D rigs) and JuraganKosGame (dialogue portraits).
 */
export const STREET_WALKER_POOL: readonly StreetWalkerSpec[] = [
  { name: 'Bu Sari', role: 'Warga Tetangga', gender: 'female', shirt: 0xec4899, tint: 0xfde8ef, glb: './models/smooth/kreator.glb', glbHeight: 1.62 },
  { name: 'Pak Budi', role: 'Warga Sekitar', gender: 'male', shirt: 0x0ea5e9, tint: 0xe2f1ff, glb: './models/smooth/pekerja.glb', glbHeight: 1.68 },
  { name: 'Nadia', role: 'Mahasiswi Sekitar', gender: 'female', shirt: 0xf59e0b, tint: 0xfef3d6, glb: './models/smooth/gadis-hijab.glb', glbHeight: 1.62 },
  { name: 'Mas Raka', role: 'Pemuda Komplek', gender: 'male', shirt: 0x10b981, tint: 0xe2fae8, glb: './models/smooth/gitaris.glb', glbHeight: 1.7 },
  { name: 'Bang Fajar', role: 'Pelari Pagi', gender: 'male', shirt: 0xf97316, tint: 0xffe4d6, glb: './models/smooth/atlet.glb', glbHeight: 1.7 },
  { name: 'Mbak Intan', role: 'Karyawati Komplek', gender: 'female', shirt: 0x8b5cf6, tint: 0xf3e8ff, glb: './models/smooth/karyawati.glb', glbHeight: 1.62 },
  { name: 'Mas Galih', role: 'Mahasiswa Tetangga', gender: 'male', shirt: 0x06b6d4, tint: 0xe0f7fa, glb: './models/smooth/mahasiswa.glb', glbHeight: 1.69 },
  { name: 'Bu Tini', role: 'Ibu Rumah Tangga', gender: 'female', shirt: 0xeab308, tint: 0xfef0d5, glb: './models/sari.glb', glbHeight: 1.62 },
  { name: 'Mas Yoga', role: 'Desainer Grafis', gender: 'male', shirt: 0x6366f1, tint: 0xe8eaf6, glb: './models/smooth/gamer.glb', glbHeight: 1.68 },
  { name: 'Pak Hendra', role: 'Pegawai Bank', gender: 'male', shirt: 0x22c55e, tint: 0xe8f5e9, glb: './models/smooth/karyawan.glb', glbHeight: 1.7 },
];

export function findStreetWalkerByName(name: string): StreetWalkerSpec | undefined {
  const clean = name.trim().toLowerCase();
  return STREET_WALKER_POOL.find((w) => w.name.toLowerCase() === clean);
}

export function resolveStreetNpcPortraitProfile(name: string): {
  gender: 'male' | 'female';
  shirt: number;
  glb: string;
  glbHeight: number;
} {
  const exact = findStreetWalkerByName(name);
  if (exact) {
    return {
      gender: exact.gender,
      shirt: exact.shirt,
      glb: exact.glb,
      glbHeight: exact.glbHeight,
    };
  }
  const female = isFemaleTenantName(name);
  const picked = pickDynamicTenantGlb(name || 'Warga', female);
  return {
    gender: female ? 'female' : 'male',
    shirt: female ? 0xec4899 : 0x0ea5e9,
    glb: picked.url,
    glbHeight: picked.height,
  };
}
