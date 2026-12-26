// Kenangan pembuka adalah cerita saja: tidak menambah XP, uang, rating atau jumlah side story.
import type { GameState, StarterTraitId } from '../types.ts';

export const INTRO_MOTIVATIONS = [
  { id: 'warisan', label: 'Menjaga warisan', line: 'Aku ingin meneruskan impian Ayah dan Ibu.' },
  { id: 'sukses', label: 'Membangun usaha', line: 'Aku ingin membuktikan usahaku bisa berhasil.' },
  { id: 'awal_baru', label: 'Memulai hidup baru', line: 'Aku ingin menemukan tempat yang bisa kusebut rumah.' },
] as const;
export type IntroMotivation = typeof INTRO_MOTIVATIONS[number]['id'];

export const INTRO_PROMISE = 'Aku akan membuat tempat ini kembali penuh dengan kehidupan.';
export const FAMILY_MESSAGE = 'Kos yang baik bukan hanya tempat tinggal, tetapi tempat seseorang merasa diterima.';
export const INTRO_MEMORY = 'Dulu Ayah memperbaiki kamar, Ibu menyambut penghuni. Setelah merantau, aku kembali ke RT 04 — kali ini tanpa mereka.';
export const INTRO_LETTER = [
  'Ayah dan Ibu menitipkan kos lama tiga kamar di RT 04, kebun di belakang kos, dan danau.',
  'Kami tidak meminta kamu jadi orang paling kaya. Rawatlah tempat ini, para penghuni, dan warga. ' + FAMILY_MESSAGE,
  'Kalau suatu hari berhasil, ingat dari mana semuanya bermula. Kami selalu bangga padamu, Nak.',
] as const;

const MEMORIES = {
  halaman: { title: 'Halaman yang kembali bersih', text: 'Dulu Ayah menyapu halaman ini sebelum penghuni bangun. Hari ini aku meneruskan kebiasaannya.' },
  lampu: { title: 'Cahaya Kamar 103', text: 'Ayah selalu bilang, perbaikan kecil bisa membuat seseorang merasa nyaman.' },
  penghuni: { title: 'Penghuni pertama', text: 'Akhirnya ada yang mempercayakan tempat tinggalnya kepadaku. Semoga mereka merasa diterima di sini.' },
  kebun: { title: 'Kebun Ibu', text: 'Ibu suka merawat tanaman di kebun belakang kos. Rasanya seperti bertemu kenangan lama.' },
  danau: { title: 'Danau penuh kenangan', text: 'Ayah pernah mengajakku menikmati sore di danau. Sekarang aku bisa memancing di sini.' },
  pasar: { title: 'Pasar RT 04', text: 'Kehidupan kampung terasa dekat lagi. Aku bisa berbelanja dan berkenalan dengan pedagang di sini.' },
  pagar: { title: 'Wajah baru kos', text: 'Cat baru mengingatkanku pada kos semasa kecil. Pelan-pelan bangunan ini hidup kembali.' },
  lampu_hias: { title: 'Teras bercahaya', text: 'Sudah lama teras ini tidak sehangat ini. Semoga penghuni betah berkumpul di sini.' },
  malam: { title: 'Surat balasan: hari pertama', text: 'Ayah, Ibu, hari pertamaku sudah selesai. Tidak mudah, tapi aku senang akhirnya pulang.' },
} as const;
export type IntroMemoryId = keyof typeof MEMORIES;
export interface IntroNarrativeProgress {
  motivation: IntroMotivation;
  memories: IntroMemoryId[];
  firstDayNote?: 'penghuni' | 'rapi' | 'mulai';
}

export function isIntroMotivation(value: unknown): value is IntroMotivation {
  return INTRO_MOTIVATIONS.some((m) => m.id === value);
}

export function isStarterTrait(value: unknown): value is StarterTraitId {
  return value === 'ramah' || value === 'cekatan' || value === 'hemat';
}

function isMemoryId(value: unknown): value is IntroMemoryId {
  return typeof value === 'string' && Object.hasOwn(MEMORIES, value);
}

export function normalizeIntroNarrative(state: GameState): void {
  const data = state.introNarrative;
  if (!data) return; // Save lama tidak dipaksa membuka prolog atau menerima kenangan baru.
  state.introNarrative = {
    motivation: isIntroMotivation(data.motivation) ? data.motivation : 'warisan',
    memories: Array.isArray(data.memories) ? [...new Set(data.memories.filter(isMemoryId))] : [],
    firstDayNote: data.firstDayNote === 'penghuni' || data.firstDayNote === 'rapi' || data.firstDayNote === 'mulai' ? data.firstDayNote : undefined,
  };
}

// starterTrait sendiri adalah bukti pilihan pernah disimpan; jangan beri bonus ganda
// sesudah reload, termasuk save dari versi prolog sebelum Phase 9.
export function selectIntroStart(state: GameState, trait: StarterTraitId, motivation: IntroMotivation): boolean {
  const alreadySelected = isStarterTrait(state.starterTrait);
  if (!alreadySelected) state.starterTrait = trait;
  state.introNarrative ??= { motivation, memories: [] };
  if (!state.story?.prologueSeen) state.introNarrative.motivation = motivation;
  return !alreadySelected;
}

export function unlockIntroMemory(state: GameState, id: IntroMemoryId): boolean {
  const progress = state.introNarrative;
  if (state.testMode || !state.story?.prologueSeen || !progress || progress.memories.includes(id)) return false;
  progress.memories.push(id);
  return true;
}

export function collectIntroMilestones(state: GameState): IntroMemoryId[] {
  if (!state.introNarrative || state.testMode || !state.story?.prologueSeen) return [];
  const newMemories: IntroMemoryId[] = [];
  const unlock = (id: IntroMemoryId) => { if (unlockIntroMemory(state, id)) newMemories.push(id); };
  if (state.trashSpots.every((spot) => spot.roomIndex !== null || !spot.active)) unlock('halaman');
  if (state.rooms.some((room) => room.id === 103 && !room.lampBroken)) unlock('lampu');
  if (state.rooms.some((room) => room.tenant !== null) || state.tenantsServed > 0) unlock('penghuni');
  if ((state.exteriorPaint && state.exteriorPaint !== 'default') || state.upgrades.fasad_mewah) unlock('pagar');
  if (state.yardDecor?.lampu_hias) unlock('lampu_hias');
  if (state.day > 1 && !state.introNarrative.memories.includes('malam')) {
    const memories = state.introNarrative.memories;
    state.introNarrative.firstDayNote = memories.includes('penghuni') ? 'penghuni' :
      memories.includes('halaman') || memories.includes('lampu') ? 'rapi' : 'mulai';
    unlock('malam');
  }
  return newMemories;
}

export function getIntroMemory(id: IntroMemoryId, state?: GameState): { title: string; text: string } {
  if (id === 'malam' && state?.introNarrative) {
    const note = state.introNarrative.firstDayNote === 'penghuni' ? ' Hari ini aku bahkan sudah menyambut penghuni.' :
      state.introNarrative.firstDayNote === 'rapi' ? ' Sedikit demi sedikit, kos mulai terawat.' :
      ' Besok aku akan mencoba lagi, dari hal kecil.';
    return { ...MEMORIES.malam, text: MEMORIES.malam.text + note };
  }
  return MEMORIES[id];
}


export function endingPromiseCallback(id: 'bangkrut' | 'kalah_rival' | 'sahabat' | 'emas' | 'bisnis' | 'seimbang', motivation: IntroMotivation): string {
  if (id === 'bangkrut') return 'Ayah, Ibu… kali ini aku belum berhasil menjaga warisan kalian. Aku akan belajar dari kegagalan ini.';
  if (id === 'kalah_rival') return 'Ayah, Ibu… aku belum memenuhi janjiku. Masih ada yang bisa kupelajari dari perjalanan ini.';
  if (id === 'bisnis') return 'Ayah, Ibu… usahaku berkembang. Tapi aku masih harus belajar membuat orang merasa diterima.';
  if (id === 'sahabat') return 'Ayah, Ibu… tempat ini kembali penuh dengan kehidupan. Kini aku punya keluarga yang lebih besar.';
  if (motivation === 'sukses') return 'Ayah, Ibu… aku berhasil membangun usahaku, dan tak lupa dari mana semuanya bermula.';
  if (motivation === 'awal_baru') return 'Ayah, Ibu… aku akhirnya menemukan rumahku kembali.';
  return 'Ayah, Ibu… aku berhasil. Tempat ini kembali penuh dengan kehidupan.';
}
