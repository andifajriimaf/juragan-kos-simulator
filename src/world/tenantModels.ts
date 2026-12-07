// Pool of detailed GLB character models used by tenants, street NPCs and laundry customers.
// Kept in its own module so the selection logic can be unit-tested without loading THREE.

export const SMOOTH_FEMALE_GLBS = [
  './models/sari.glb',
  './models/smooth/gadis-hijab.glb',
  './models/smooth/karyawati.glb',
  './models/smooth/kreator.glb',
];
export const SMOOTH_MALE_GLBS = [
  './models/smooth/mahasiswa.glb',
  './models/smooth/karyawan.glb',
  './models/smooth/gamer.glb',
  './models/smooth/atlet.glb',
  './models/smooth/gitaris.glb',
  './models/smooth/pekerja.glb',
];

const FEMALE_NAME_RE =
  /\b(rina|nabila|putri|dinda|siska|ayu|citra|maya|tia|vina|dewi|lestari|fitri|tasya|bella|nadia|sari|tari|mega|intan|wulan|nisa|tiara|zahra|anggita|lintang|darmi|rini|ibu|bu|mbak|mbah)\b/i;

export function isFemaleTenantName(name: string, hasHijab?: boolean): boolean {
  if (hasHijab) return true;
  return FEMALE_NAME_RE.test(name);
}

export function pickDynamicTenantGlb(
  name: string,
  female: boolean,
  archetype?: string
): { url: string; height: number } {
  if (female) {
    if (archetype === 'kreator') return { url: './models/smooth/kreator.glb', height: 1.63 };
    if (archetype === 'karyawan') return { url: './models/smooth/karyawati.glb', height: 1.62 };
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
    return { url: SMOOTH_FEMALE_GLBS[h % SMOOTH_FEMALE_GLBS.length], height: 1.62 };
  }
  if (archetype === 'gamer') return { url: './models/smooth/gamer.glb', height: 1.68 };
  if (archetype === 'mahasiswa') return { url: './models/smooth/mahasiswa.glb', height: 1.69 };
  if (archetype === 'karyawan') return { url: './models/smooth/karyawan.glb', height: 1.7 };
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return { url: SMOOTH_MALE_GLBS[h % SMOOTH_MALE_GLBS.length], height: 1.69 };
}
