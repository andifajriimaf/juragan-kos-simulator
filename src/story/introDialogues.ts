/** Dialog pembuka singkat; praktik fitur ada pada tutorial saat bermain. */
import type { StarterTraitId } from '../types.ts';
import { FAMILY_MESSAGE, INTRO_MOTIVATIONS, INTRO_PROMISE, type IntroMotivation } from './introNarrative.ts';

export function buildPakRtPrologueText(playerName: string): string {
  const name = playerName.trim() || 'Juragan';
  return `Selamat pulang, ${name}! Saya Pak RT Hendra. Dulu Ayah dan Ibumu selalu membantu warga, termasuk saya. Sejak mereka pergi, kos tiga kamar Blok A ini tak terurus. Jangan khawatir, kamu tidak sendirian. Mari beri nama kos ini.`;
}

export function buildPakRtNameReactionText(chosenName: string, playerName: string, trait?: StarterTraitId, cinematic = false): string {
  const kos = chosenName.trim() || 'Kos Berkah';
  const name = playerName.trim() || 'Juragan';
  const reaction = trait === 'ramah' ? 'Keramahanmu mengingatkan saya pada orang tuamu.' :
    trait === 'cekatan' ? 'Kerjakan satu per satu, tak perlu terburu-buru.' :
    trait === 'hemat' ? 'Bijak memakai modal itu bekal yang baik.' : 'Semoga membawa berkah.';
  if (cinematic) return `Nama yang bagus, ${name}! Semoga ${kos} ramai lagi. ${reaction} Mari saya kenalkan lingkungan sekitar.`;
  return `Nama yang bagus, ${name}! Semoga ${kos} ramai lagi. ${reaction} Di belakang kos ada kebun, di area Kebun & Danau ada tempat memancing. Di Pasar RT 04 kamu dapat belanja dan menyapa pedagang. Jelajahi saat siap, ya!`;
}

/** Referensi tur lanjutan, bukan daftar mekanik yang wajib dibaca di intro. */
export function buildPakRtVillageTourText(chosenName: string): string {
  const kos = chosenName.trim() || 'Kos Berkah';
  return `Kelak ${kos} bisa diperluas ke Lantai 2 & Blok B. Di Kebun KosKita dan Danau Mancing, hasilnya dapat dikirim lewat Kotak Kirim. Kunjungi Warung Pecel Bu Dewi, kelola Laundry atau Kios Teras jika tersedia, dan sapa warga, beri bingkisan, serta ikuti Festival 4 Musim untuk membuka Heart Events.`;
}

export function buildIntroClosingMonologueText(kosName: string, motivation: IntroMotivation = 'warisan'): string {
  const kos = kosName.trim() || 'Kos Berkah';
  const line = INTRO_MOTIVATIONS.find((m) => m.id === motivation)?.line ?? INTRO_MOTIVATIONS[0].line;
  return `Ayah, Ibu... aku sudah pulang. ${line} ${FAMILY_MESSAGE} ${INTRO_PROMISE} Hari ini perjalanan ${kos} dimulai.`;
}
