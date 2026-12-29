import type { NamedArcId, TenantArchetype, TenantData, TenantTrait } from '../../types.ts';

const greetings: Record<TenantTrait, string> = {
  rapi: 'Permisi, Juragan.',
  jorok: 'Nggak ribet, Gan.',
  berisik: 'Halo, Gan! Seru nih!',
  pelit: 'Lagi hemat, Gan.',
  ramah: 'Halo, Juragan!',
};

const questions: Record<TenantArchetype, string> = {
  mahasiswa: 'Ada kamar tenang buat nugas?',
  karyawan: 'Ada kamar nyaman buat istirahat?',
  gamer: 'WiFi kuat buat main bareng?',
  anak_rantau: 'Ada kamar yang ramah di kantong?',
  kreator: 'Ada kamar terang buat bikin konten?',
  desainer: 'Boleh lihat kamar yang estetik?',
  wfh: 'Ada kamar tenang buat kerja?',
};

const storyQuestions: Record<NamedArcId, string> = {
  dimas: 'Halo, Gan! Ada tempat tenang buat kejar skripsi?',
  sari: 'Permisi, boleh lihat kamar yang rapi dan sejuk?',
  ucok: 'Hei, Gan! Motor aman diparkir habis narik, kan?',
  rina_tono: 'Kami berdua, Gan. Ada kamar yang praktis?',
  mbah_darmi: 'Nak, ada kamar di bawah? Mbah sulit naik tangga.',
  bayu: 'Halo, Gan! Dari sini dekat ke kampus, kan?',
  anggita: 'Permisi, ada kamar tenang dengan WiFi stabil?',
  fajar: 'Ada kamar dengan meja buat menyusun skripsi?',
  lintang: 'Hai, Gan! Ada sudut cantik buat syuting?',
};

export function prospectiveQuestion(pt: Pick<TenantData, 'storyArcId' | 'archetype' | 'trait'>): string {
  if (pt.storyArcId && storyQuestions[pt.storyArcId]) return storyQuestions[pt.storyArcId];
  const greeting = greetings[pt.trait ?? 'ramah'] ?? 'Permisi, Juragan.';
  return greeting + ' ' + (questions[pt.archetype] ?? 'Ada kamar kosong?');
}

export function briefWish(summary: string): string {
  return summary.replace(/^(Idaman: |Minta |Pengen |Cari |Butuh |Suka |Cukup )/i, '')
    .replace(/\bcat /gi, '').replace('lukisan wall art', 'lukisan')
    .replace(/,? & /g, ', ').replace(/[.!]$/, '');
}
