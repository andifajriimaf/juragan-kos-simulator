/** Dialog pembuka singkat; praktik fitur ada pada tutorial saat bermain. */
import type { StarterTraitId } from '../types.ts';
import { introName, INTRO_MOTIVATIONS, INTRO_PROMISE, type IntroMotivation } from './introNarrative.ts';

export function buildPakRtPrologueText(playerName: string): string {
  const name = introName(playerName, 'Nak');
  return `Selamat pulang, ${name}. Senang rasanya melihatmu di sini lagi. Sejak penghuni terakhir pindah, tiga kamar di Blok A kosong. Bapak cuma sempat menengok sesekali. Ini kunci ketiganya. Sudah kepikiran mau kasih nama apa?`;
}

export function buildPakRtNameReactionText(chosenName: string, playerName: string, trait?: StarterTraitId, cinematic = false): string {
  const kos = chosenName.trim() || 'Kos Berkah';
  const name = introName(playerName, 'Nak');
  const reaction = trait === 'ramah' ? 'Senyummu mirip sekali dengan senyum ibumu.' :
    trait === 'cekatan' ? 'Kerjakan satu per satu, tak perlu terburu-buru.' :
    trait === 'hemat' ? 'Bijak memakai modal itu bekal yang baik.' : 'Semoga membawa berkah.';
  if (cinematic) return `Nama yang bagus, ${name}! Semoga ${kos} ramai lagi. ${reaction} Mari Bapak kenalkan lingkungan sekitar.`;
  return `Nama yang bagus, ${name}! Semoga ${kos} ramai lagi. ${reaction} Kebun keluarga ada di belakang kos. Danau milik kampung itu tempat memancing kita dulu. Di Pasar RT 04 kamu dapat belanja dan menyapa pedagang. Jelajahi saat siap, ya!`;
}

/** Referensi tur lanjutan, bukan daftar mekanik yang wajib dibaca di intro. */
export function buildPakRtVillageTourText(chosenName: string): string {
  const kos = chosenName.trim() || 'Kos Berkah';
  return `Kelak ${kos} bisa diperluas ke Lantai 2 & Blok B. Di Kebun Juragan dan Danau Mancing, hasilnya dapat dikirim lewat Kotak Kirim. Kunjungi Warung Pecel Bu Dewi, kelola Laundry atau Kios Teras jika tersedia, dan sapa warga, beri bingkisan, serta ikuti Festival 4 Musim untuk membuka Heart Events.`;
}

export function buildIntroClosingMonologueText(kosName: string, motivation: IntroMotivation = 'warisan'): string {
  const kos = kosName.trim() || 'Kos Berkah';
  const line = INTRO_MOTIVATIONS.find((m) => m.id === motivation)?.line ?? INTRO_MOTIVATIONS[0].line;
  return `Ayah, Ibu… kunci ${kos} sudah di tanganku. ${line} ${INTRO_PROMISE}`;
}
