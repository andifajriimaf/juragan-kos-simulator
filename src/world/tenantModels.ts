// Pool of detailed GLB character models used by tenants, street NPCs and laundry customers.
// Kept in its own module so the selection logic can be unit-tested without loading THREE.

export function defaultNpcModel(gender: 'male' | 'female') {
  return gender === 'female'
    ? { gender, glb: './models/smooth/karyawati.glb', height: 1.62 }
    : { gender, glb: './models/smooth/mahasiswa.glb', height: 1.68 };
}

export const SMOOTH_FEMALE_GLBS = [
  './models/npcs/sari.glb',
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
  /\b(rina|nabila|putri|dinda|siska|ayu|citra|maya|tia|vina|dewi|lestari|fitri|tasya|bella|nadia|nadine|clarissa|keisha|alya|laras|sari|tari|mega|intan|wulan|nisa|tiara|zahra|anggita|lintang|darmi|rini|tini|wati|siti|dina|luna|rani|vivi|linda|sinta|ani|yuni|laila|farah|amel|cinta|nina|ibu|bu|mbak|mbah|teh|nenek)\b/i;

export function isFemaleTenantName(
  name: string,
  hasHijab?: boolean,
  explicitGender?: 'male' | 'female'
): boolean {
  if (explicitGender === 'female') return true;
  if (explicitGender === 'male') return false;
  if (hasHijab) return true;
  return FEMALE_NAME_RE.test(name);
}

export function pickDynamicTenantGlb(
  name: string,
  female: boolean,
  archetype?: string,
  usedUrls?: ReadonlySet<string>
): { url: string; height: number } {
  const pool = female ? SMOOTH_FEMALE_GLBS : SMOOTH_MALE_GLBS;
  const defaultHeight = female ? 1.62 : 1.69;
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;

  let preferred: { url: string; height: number };
  if (female) {
    if (archetype === 'kreator') preferred = { url: './models/smooth/kreator.glb', height: 1.63 };
    else if (archetype === 'karyawan') preferred = { url: './models/smooth/karyawati.glb', height: 1.62 };
    else preferred = { url: pool[h % pool.length], height: defaultHeight };
  } else {
    if (archetype === 'gamer') preferred = { url: './models/smooth/gamer.glb', height: 1.68 };
    else if (archetype === 'mahasiswa') preferred = { url: './models/smooth/mahasiswa.glb', height: 1.69 };
    else if (archetype === 'karyawan') preferred = { url: './models/smooth/karyawan.glb', height: 1.7 };
    else preferred = { url: pool[h % pool.length], height: defaultHeight };
  }

  if (usedUrls && usedUrls.has(preferred.url)) {
    for (let offset = 0; offset < pool.length; offset++) {
      const candidate = pool[(h + offset) % pool.length];
      if (!usedUrls.has(candidate)) {
        return { url: candidate, height: defaultHeight };
      }
    }
  }
  return preferred;
}

/** Same fallback for the world and for a conversation opened before the visitor spawns. */
export function pickProspectiveGlb(rooms: readonly RoomTenantGlbRef[], name: string, female: boolean, archetype?: string) {
  const used = new Set<string>();
  rooms.forEach((room, index) => {
    if (room.tenant) used.add(pickUniqueTenantGlbForRoom(rooms, index).url);
  });
  return pickDynamicTenantGlb(name, female, archetype, used);
}

export interface RoomTenantGlbRef {
  tenant: { name: string; archetype?: string; hasHijab?: boolean; gender?: 'male' | 'female' } | null;
}

/**
 * Picks a deterministic GLB for each occupied room while avoiding duplicate
 * character models across rooms until every model in that gender pool is used.
 */
export function pickUniqueTenantGlbForRoom(
  rooms: readonly RoomTenantGlbRef[],
  targetIdx: number
): { url: string; height: number } {
  const used = new Set<string>();
  for (let i = 0; i < rooms.length; i++) {
    const t = rooms[i]?.tenant;
    if (!t) continue;
    const female = isFemaleTenantName(t.name, t.hasHijab, t.gender);
    const picked = pickDynamicTenantGlb(t.name, female, t.archetype, used);
    if (i === targetIdx) return picked;
    used.add(picked.url);
  }
  const fallbackTenant = rooms[targetIdx]?.tenant;
  if (fallbackTenant) {
    return pickDynamicTenantGlb(
      fallbackTenant.name,
      isFemaleTenantName(fallbackTenant.name, fallbackTenant.hasHijab, fallbackTenant.gender),
      fallbackTenant.archetype
    );
  }
  return { url: SMOOTH_MALE_GLBS[0], height: 1.69 };
}
