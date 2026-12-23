// 6.5.3 & 6.5.4: reaksi penghuni terhadap fasilitas baru, kebersihan, & kerusakan.
// Semua fungsi murni (tanpa DOM/Three.js): menyusun teks reaksi dari kondisi nyata
// sehingga penghuni tidak diam saja saat kosan diupgrade, kotor, atau baru diperbaiki.

import type { GameState, GlobalUpgradeType, RoomState } from '../../types.ts';

// ── 6.5.3: reaksi terhadap upgrade fasilitas ─────────────────────────────────

export interface FacilityReactionSpec {
  readonly id: string;
  readonly label: string;
  /** Kalimat penghuni saat fasilitas ini baru terpasang. */
  readonly lines: readonly string[];
}

const FACILITY_REACTIONS: Readonly<Record<GlobalUpgradeType, Omit<FacilityReactionSpec, 'id'>>> = {
  rak_sepatu: {
    label: 'Rak Sepatu Bersama',
    lines: [
      'Juragan, rak sepatunya keren! Sekarang sandal & sepatu nggak berserakan lagi di teras 👍',
      'Makasih rak sepatunya, Juragan. Teras jadi rapi & nggak bikin kesal pagi-pagi.',
    ],
  },
  dispenser_bersama: {
    label: 'Dispenser Bersama',
    lines: [
      'Wah ada dispenser bersama! Nggak perlu beli air galon sendiri lagi, makasih Juragan 🙏',
      'Dispenser-nya sangat membantu, Juragan. Air minum dingin tinggal ambil.',
    ],
  },
  jemuran_bersama: {
    label: 'Jemuran Bersama',
    lines: [
      'Jemurannya lega banget Juragan, cucian saya nggak numpuk di kamar lagi!',
      'Makasih jemuran bersama, Juragan. Baju keringnya lebih cepat & rapi.',
    ],
  },
  wifi_pro: {
    label: 'Router WiFi Fiber',
    lines: [
      'Juragan, WiFi-nya kencang banget sekarang! Nonton & meeting lancar 👍',
      'Makasih upgrade WiFi-nya, Juragan. Nggak putus-putus lagi pas kerja.',
    ],
  },
  cctv_gerbang: {
    label: 'CCTV Gerbang',
    lines: [
      'Ada CCTV di gerbang, saya jadi lebih tenang ninggalin motor, Juragan.',
      'Makasih CCTV-nya, Juragan. Kosan terasa lebih aman.',
    ],
  },
  talang_air: {
    label: 'Talang Air',
    lines: [
      'Talang airnya bagus Juragan, halaman nggak becek lagi pas hujan.',
      'Sejak ada talang air, dinding kamar saya nggak rembes. Makasih ya Juragan!',
    ],
  },
  mcb_baru: {
    label: 'Panel MCB Standar SNI',
    lines: [
      'Listriknya jadi stabil Juragan, nggak jeglek-jeglek lagi pas malam.',
      'Makasih MCB barunya, Juragan. Saya jadi tenang pakai setrika & laptop.',
    ],
  },
  taman_mewah: {
    label: 'Taman Mewah',
    lines: [
      'Taman barunya adem banget Juragan! Sore-sore enak buat duduk santai 🌳',
      'Makasih tamannya, Juragan. Suasana kosan jadi jauh lebih segar.',
    ],
  },
  kolam_mewah: {
    label: 'Kolam Koi Mewah',
    lines: [
      'Juragan, kolamnya bikin betah! Suka ngeliatin ikan koi sambil ngopi 🐟',
      'Kolam koi-nya keren, Juragan. Capek kerja langsung hilang lihat airnya.',
    ],
  },
  fasad_mewah: {
    label: 'Renovasi Fasad Mewah',
    lines: [
      'Fasad kosan sekarang mewah banget Juragan, saya sampai bangga kalau ada tamu!',
      'Wah tampilan depannya beda kelas, Juragan. Makasih sudah terus membangun.',
    ],
  },
  lantai_2: {
    label: 'Lantai 2',
    lines: [
      'Kosan sekarang dua lantai, Juragan! Kelihatan makin serius dikelola 👍',
      'Makasih sudah menambah lantai, Juragan. Kamar saya jadi lebih lega.',
    ],
  },
  lahan_baru: {
    label: 'Blok B',
    lines: [
      'Blok B-nya sudah berdiri, Juragan! Kosan ini makin ramai & hidup.',
      'Makasih sudah membangun Blok B, Juragan. Saya kebetulan pengen pindah ke sana nanti 😄',
    ],
  },
  blok_b_lantai_2: {
    label: 'Lantai 2 Blok B',
    lines: [
      'Blok B sampai dua lantai, Juragan! Bener-bener kosan kelas wahid sekarang.',
      'Makasih Blok B Lt.2-nya, Juragan. Pemandangan dari atas enak banget.',
    ],
  },
  lift: {
    label: 'Lift',
    lines: [
      'Juragan, ada lift! Nggak perlu naik turun tangga bawa galon lagi 😄',
      'Makasih lift-nya, Juragan. Setelah kuliah/kerja, ini penyelamat banget.',
    ],
  },
  laundry_mewah: {
    label: 'Laundry Premium',
    lines: [
      'Laundry di kos jadi makin pro Juragan! Tinggal antar, besok wangi rapi.',
      'Makasih Laundry premium-nya, Juragan. Waktu saya jadi kepakai buat hal lain.',
    ],
  },
  panel_surya: {
    label: 'Panel Surya',
    lines: [
      'Panel suryanya keren Juragan — listrik lebih hemat katanya? Kosan jadi modern.',
      'Makasih panel suryanya, Juragan. Lampu halaman malam-malam tetap terang.',
    ],
  },
  filter_tandon: {
    label: 'Filter Tandon',
    lines: [
      'Airnya sekarang jernih, Juragan! Nggak bau lagi pas mandi 👍',
      'Makasih filter tandon-nya, Juragan. Air kamar mandi jadi lebih bersih.',
    ],
  },
};

/** Fasilitas global yang mungkin dipuji penghuni beserta label ramahnya. */
export const FACILITY_REACTION_IDS: readonly GlobalUpgradeType[] = Object.keys(
  FACILITY_REACTIONS
) as GlobalUpgradeType[];

export function facilityReactionSpec(id: GlobalUpgradeType): FacilityReactionSpec {
  const spec = FACILITY_REACTIONS[id];
  return { id, label: spec.label, lines: spec.lines };
}

/** Daftar fasilitas yang sedang terpasang (stabil & terurut, dipakai untuk deteksi baru). */
export function listHomeFacilities(state: Pick<GameState, 'upgrades' | 'kosTheme' | 'exteriorPaint'>): string[] {
  const list: string[] = [];
  for (const id of FACILITY_REACTION_IDS) {
    if (state.upgrades?.[id]) list.push(id);
  }
  const theme = state.kosTheme;
  if (theme && theme !== 'klasik') list.push(`tema:${theme}`);
  const paint = state.exteriorPaint;
  if (paint && paint !== 'default') list.push(`cat:${paint}`);
  return list;
}

/** Fasilitas baru yang belum pernah direaksi sebelumnya (urutan sesuai katalog). */
export function detectNewFacilities(
  seen: readonly string[] | undefined,
  current: readonly string[]
): string[] {
  const known = new Set(seen ?? []);
  const fresh: string[] = [];
  for (const id of current) {
    if (!known.has(id)) fresh.push(id);
  }
  return fresh;
}

/** Teks reaksi penghuni terhadap satu fasilitas baru (deterministik, tanpa acak). */
export function buildFacilityReaction(id: string, tenantName: string, day: number): string | null {
  if (id.startsWith('tema:')) {
    const theme = id.slice(5);
    return `Juragan, tema kosan baru (${theme}) bagus banget! Suasananya jadi lebih nyaman buat saya.`;
  }
  if (id.startsWith('cat:')) {
    return 'Makasih sudah mengecat kosan, Juragan! Halaman & tembok jadi terlihat segar.';
  }
  if (!(id in FACILITY_REACTIONS)) return null;
  const spec = FACILITY_REACTIONS[id as GlobalUpgradeType];
  let hash = 0;
  for (let i = 0; i < tenantName.length; i++) hash = (hash * 31 + tenantName.charCodeAt(i)) | 0;
  const index = Math.abs(hash + day) % spec.lines.length;
  return spec.lines[index];
}

// ── 6.5.4: reaksi kebersihan & kerusakan ─────────────────────────────────────

/** Jumlah tumpukan sampah aktif di depan kamar ini. */
export function trashAtRoom(trashSpots: GameState['trashSpots'], roomIndex: number): number {
  let count = 0;
  for (const spot of trashSpots ?? []) {
    if (spot.active && spot.roomIndex === roomIndex) count += 1;
  }
  return count;
}

/** Jumlah seluruh tumpukan sampah aktif di halaman/teras. */
export function activeTrashCount(trashSpots: GameState['trashSpots']): number {
  let count = 0;
  for (const spot of trashSpots ?? []) if (spot.active) count += 1;
  return count;
}

export type RoomDefectToken = 'lampu' | 'furnitur' | 'sampah' | 'bocor';

export interface RoomDefectSummary {
  /** Tanda stabil untuk menyimpan riwayat (`lampu|sampah` atau `-` bila bersih). */
  readonly signature: string;
  readonly tokens: readonly RoomDefectToken[];
  readonly labels: readonly string[];
}

const DEFECT_ORDER: readonly RoomDefectToken[] = ['lampu', 'bocor', 'furnitur', 'sampah'];

const DEFECT_LABELS: Readonly<Record<RoomDefectToken, string>> = {
  lampu: 'lampu mati',
  bocor: 'kebocoran',
  furnitur: 'furnitur rusak',
  sampah: 'sampah menumpuk',
};

/** Ringkas masalah nyata sebuah kamar (lampu, kebocoran/keluhan, furnitur, sampah). */
export function describeRoomDefects(room: RoomState, trashCount: number): RoomDefectSummary {
  const tokens: RoomDefectToken[] = [];
  if (room.lampBroken) tokens.push('lampu');
  const complaint = room.tenant?.complaint;
  if (complaint && !complaint.resolved) tokens.push('bocor');
  const conditions = room.furnitureCondition;
  if (conditions) {
    for (const id of Object.keys(conditions) as (keyof typeof conditions)[]) {
      if (!room.furniture[id]) continue;
      const value = conditions[id];
      if (typeof value === 'number' && value < 40) {
        tokens.push('furnitur');
        break;
      }
    }
  }
  if (trashCount > 0) tokens.push('sampah');
  const ordered = DEFECT_ORDER.filter((token) => tokens.includes(token));
  return {
    signature: ordered.length === 0 ? '-' : ordered.join('|'),
    tokens: ordered,
    labels: ordered.map((token) => DEFECT_LABELS[token]),
  };
}

const DEFECT_GRIPES: Readonly<Record<RoomDefectToken, readonly string[]>> = {
  lampu: [
    'Juragan, lampu kamar saya masih mati nih. Malam jadi gelap & susah belajar 🙏',
    'Lampu kamar saya putus, Juragan. Boleh dibantu ganti hari ini?',
  ],
  bocor: [
    'Juragan, masih ada kebocoran/kerusakan di kamar saya. Tolong dicek ya 🙏',
    'Keluhan saya belum beres, Juragan. Takut makin parah kalau dibiarkan.',
  ],
  furnitur: [
    'Juragan, furnitur di kamar saya sudah mulai rusak. Boleh diservis?',
    'Kasur/meja saya goyang, Juragan. Takut makin parah kalau dipakai terus.',
  ],
  sampah: [
    'Juragan, sampah di depan kamar saya numpuk & mulai bau. Boleh dibersihkan?',
    'Sampah di teras kamar saya belum diangkut, Juragan. Agak mengganggu.',
  ],
};

const DEFECT_THANKS: Readonly<Record<RoomDefectToken, readonly string[]>> = {
  lampu: [
    'Lampu kamar saya sudah nyala lagi, Juragan. Makasih ya, jadi enak belajar 🙏',
    'Wah lampunya sudah diganti! Makasih Juragan, kamar jadi terang.',
  ],
  bocor: [
    'Keluhan saya sudah ditangani, Juragan. Makasih sudah cepat respon 👍',
    'Sudah nggak bocor lagi, Juragan. Makasih ya!',
  ],
  furnitur: [
    'Furnitur saya sudah diservis, Juragan. Makasih, dipakai jadi nyaman.',
    'Makasih sudah benerin perabot kamar saya, Juragan 👍',
  ],
  sampah: [
    'Sampah depan kamar sudah bersih, Juragan. Makasih ya, jadi adem!',
    'Terima kasih sudah diangkut sampahnya, Juragan. Halaman jadi rapi.',
  ],
};

function pickReaction(lines: readonly string[], seed: number): string {
  const index = Math.abs(Math.floor(seed)) % lines.length;
  return lines[index];
}

/** Keluhan penghuni saat muncul masalah baru di kamarnya (null bila tidak ada token baru). */
export function buildDefectGripe(
  tokens: readonly RoomDefectToken[],
  tenantName: string,
  day: number
): string | null {
  if (tokens.length === 0) return null;
  const token = tokens[0];
  return pickReaction(DEFECT_GRIPES[token], day + tenantName.length);
}

/** Ucapan terima kasih saat masalah kamar selesai (null bila tidak ada token yang beres). */
export function buildDefectThanks(
  tokens: readonly RoomDefectToken[],
  tenantName: string,
  day: number
): string | null {
  if (tokens.length === 0) return null;
  const token = tokens[0];
  return pickReaction(DEFECT_THANKS[token], day + tenantName.length);
}

/** Keluhan halaman kotor saat sampah menumpuk (dipakai sekali per hari, maks). */
export function buildCleanlinessGripe(
  yardTrashCount: number,
  tenantName: string,
  day: number
): string | null {
  if (yardTrashCount < 3) return null;
  const lines = [
    'Juragan, halaman kosan sudah numpuk sampah nih. Bau & bikin nggak nyaman, tolong dibersihkan ya 🙏',
    'Maaf mengganggu Juragan, tapi sampah di halaman sudah banyak. Bisa disapu/angkut?',
  ];
  return pickReaction(lines, day + tenantName.length);
}
