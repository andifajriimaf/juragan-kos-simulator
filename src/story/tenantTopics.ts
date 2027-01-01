import type { NamedArcId, TenantData } from '../types.ts';
import type { SideStoryDef } from './story.ts';

export type TenantProfile = Pick<TenantData, 'name' | 'daysStayed'> &
  Partial<Pick<TenantData, 'archetype' | 'storyArcId' | 'storyArcDone'>>;

const interests: Record<NamedArcId, string> = {
  dimas: 'kipas_mati_siang',
  sari: 'telat_gajian',
  ucok: 'peliharaan_nyasar', // Kunci motor hilang.
  rina_tono: 'masak_teras',
  mbah_darmi: 'bu_dewi_menu_sarapan',
  bayu: 'rendang_kiriman',
  anggita: 'titip_paket_kampung',
  fajar: 'akhir_bulan_mie',
  lintang: 'konten_review_kos',
};

export function fitsTenant(id: string, tenant: TenantProfile): boolean {
  const arc = tenant.storyArcId;
  const student = tenant.archetype === 'mahasiswa';
  switch (id) {
    case 'skripsi_begadang':
    case 'syukuran_wisuda':
      // Dimas dan Fajar punya alur kelulusan sendiri. Bayu baru masuk kuliah.
      return student && !arc;
    case 'latihan_akustik':
      return student && !(arc && tenant.storyArcDone);
    case 'telat_gajian':
    case 'promosi_kantor':
    case 'gajian_terima_kasih':
    case 'gajian_rencana_baru':
      return (tenant.archetype === 'karyawan' || tenant.archetype === 'wfh') &&
        !(arc === 'anggita' && tenant.storyArcDone);
    case 'galau_malam_minggu':
      return arc !== 'rina_tono' && arc !== 'mbah_darmi';
    case 'titip_paket_kampung':
    case 'rendang_kiriman':
      return arc !== 'mbah_darmi';
    case 'konten_review_kos':
      return tenant.archetype === 'kreator' || tenant.archetype === 'desainer' || tenant.archetype === 'gamer';
    default:
      return true;
  }
}

// Urutan stabil saat memuat save. Cerita lanjutan yang sudah terbuka didahulukan.
export function orderTopics(topics: SideStoryDef[], tenant: TenantProfile): SideStoryDef[] {
  if (topics.length < 2) return topics;
  let seed = 0;
  for (const ch of tenant.name) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) >>> 0;
  const offset = seed % topics.length;
  const favorite = tenant.storyArcId ? interests[tenant.storyArcId] : undefined;
  const rank = (s: SideStoryDef) => s.requiresChoice ? 0 : s.requiresCompleted ? 1 : s.id === favorite ? 2 : 3;
  return topics.slice(offset).concat(topics.slice(0, offset)).sort((a, b) => rank(a) - rank(b));
}
