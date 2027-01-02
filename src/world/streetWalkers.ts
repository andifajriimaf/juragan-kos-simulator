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
  { name: 'Bu Sari', role: 'Warga Tetangga', gender: 'female', shirt: 0xec4899, tint: 0xfde8ef, glb: './models/warga/warga-bu-sari.glb', glbHeight: 1.62 },
  { name: 'Pak Budi', role: 'Warga Sekitar', gender: 'male', shirt: 0x0ea5e9, tint: 0xe2f1ff, glb: './models/warga/warga-pak-budi.glb', glbHeight: 1.68 },
  { name: 'Nadia', role: 'Mahasiswi Sekitar', gender: 'female', shirt: 0xf59e0b, tint: 0xfef3d6, glb: './models/warga/warga-nadia.glb', glbHeight: 1.62 },
  { name: 'Mas Raka', role: 'Pemuda Komplek', gender: 'male', shirt: 0x10b981, tint: 0xe2fae8, glb: './models/warga/warga-mas-raka.glb', glbHeight: 1.7 },
  { name: 'Bang Fajar', role: 'Pelari Pagi', gender: 'male', shirt: 0xf97316, tint: 0xffe4d6, glb: './models/warga/warga-bang-fajar.glb', glbHeight: 1.7 },
  { name: 'Mbak Intan', role: 'Karyawati Komplek', gender: 'female', shirt: 0x8b5cf6, tint: 0xf3e8ff, glb: './models/warga/warga-mbak-intan.glb', glbHeight: 1.62 },
  { name: 'Mas Galih', role: 'Mahasiswa Tetangga', gender: 'male', shirt: 0x06b6d4, tint: 0xe0f7fa, glb: './models/warga/warga-mas-galih.glb', glbHeight: 1.69 },
  { name: 'Bu Tini', role: 'Ibu Rumah Tangga', gender: 'female', shirt: 0xeab308, tint: 0xfef0d5, glb: './models/warga/warga-bu-tini.glb', glbHeight: 1.62 },
  { name: 'Mas Yoga', role: 'Desainer Grafis', gender: 'male', shirt: 0x6366f1, tint: 0xe8eaf6, glb: './models/warga/warga-mas-yoga.glb', glbHeight: 1.68 },
  { name: 'Pak Wahyu', role: 'Pegawai Bank', gender: 'male', shirt: 0x22c55e, tint: 0xe8f5e9, glb: './models/warga/warga-pak-wahyu.glb', glbHeight: 1.7 },
];

export function findStreetWalkerByName(name: string): StreetWalkerSpec | undefined {
  const clean = name.trim().toLowerCase();
  return STREET_WALKER_POOL.find((w) => w.name.toLowerCase() === clean);
}

export function resolveNonHumanSpeakerIcon(name: string): { emoji: string; bg: string } | null {
  const clean = name.trim().toLowerCase();
  if (!clean) return null;
  if (clean.includes('anjing') || clean.includes('pug')) return { emoji: '🐶', bg: '#fef3c7' };
  if (clean.includes('kucing')) return { emoji: '🐱', bg: '#ffedd5' };
  if (clean.includes('pln') || clean.includes('listrik') || clean.includes('pdam') || clean.includes('tagihan')) return { emoji: '⚡', bg: '#fef9c3' };
  if (clean.includes('grup wa') || clean.includes('whatsapp')) return { emoji: '💬', bg: '#dcfce7' };
  if (clean.includes('kejadian') || clean.includes('insiden')) return { emoji: '⚠️', bg: '#fee2e2' };
  if (clean.includes('pos ronda')) return { emoji: '🛡️', bg: '#e0f2fe' };
  if (clean.includes('catatan') || clean.includes('keuangan') || clean.includes('kas ') || clean.includes('pajak')) {
    return { emoji: '📒', bg: '#dcfce7' };
  }
  if (
    clean.includes('berita') ||
    clean.includes('pengumuman') ||
    clean.includes('edaran') ||
    clean.includes('warta') ||
    clean.includes('kabar kampung')
  ) {
    return { emoji: '📰', bg: '#dbeafe' };
  }
  return null;
}

export function makeSpeakerIconDataUrl(emoji: string, bg: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="20" fill="${bg}"/><text x="64" y="82" text-anchor="middle" font-size="64">${emoji}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function signatureSpeakerModel(name: string): Pick<StreetWalkerSpec, 'gender' | 'glb' | 'glbHeight'> | undefined {
  switch (name.trim().toLowerCase()) {
    case 'pak rt': case 'pak rw': case 'pak rt hendra':
      return { gender: 'male', glb: './models/npcs/pak-rt-hendra.glb', glbHeight: 1.68 };
    case 'juragan somad': case 'somad':
      return { gender: 'male', glb: './models/smooth/juragan-somad.glb', glbHeight: 1.74 };
    case 'bu dewi':
      return { gender: 'female', glb: './models/smooth/bu-dewi.glb', glbHeight: 1.62 };
    case 'mbak rini':
      return { gender: 'female', glb: './models/smooth/laundry-staff.glb', glbHeight: 1.62 };
    case 'kang ujang':
      return { gender: 'male', glb: './models/smooth/montir-staff.glb', glbHeight: 1.7 };
    case 'tamu jam malam': case 'tamu tengah malam': case 'tamu berbayar malam': case 'tamu asing':
      return { gender: 'male', glb: './models/smooth/tamu-malam.glb', glbHeight: 1.68 };
  }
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
  const signature = signatureSpeakerModel(name);
  if (signature) return { ...signature, shirt: signature.gender === 'female' ? 0xec4899 : 0x0ea5e9 };
  const female = isFemaleTenantName(name);
  const picked = pickDynamicTenantGlb(name || 'Warga', female);
  return {
    gender: female ? 'female' : 'male',
    shirt: female ? 0xec4899 : 0x0ea5e9,
    glb: picked.url,
    glbHeight: picked.height,
  };
}
