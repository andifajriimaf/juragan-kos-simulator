// 6.5.2 & 6.5.4: suasana hati (mood) penghuni.
// Mood dihitung dari kondisi nyata yang dirasakan penghuni: kepuasan, keluhan &
// kerusakan kamar, kebersihan halaman/teras, WiFi, cuaca, jam, dan hubungan dengan
// tetangga kamar. Hasilnya dipakai untuk memilih kalimat sapaan yang sesuai
// (lihat `greeting.ts`) supaya dialog tidak lagi monoton.
// Murni: tanpa DOM/Three.js, tidak menulis state.

import type { GameState, RoomState } from '../../types.ts';
import { getRoomChemistrySummary } from './neighborChemistry.ts';

export type TenantMoodId = 'ceria' | 'tenang' | 'lelah' | 'kesal' | 'kecewa';

export interface TenantMoodLook {
  readonly id: TenantMoodId;
  readonly label: string;
  readonly emoji: string;
  readonly color: string;
  readonly tone: 'positif' | 'netral' | 'negatif';
  /** Penjelasan singkat untuk UI (satu baris). */
  readonly note: string;
}

export const TENANT_MOODS: Readonly<Record<TenantMoodId, TenantMoodLook>> = {
  ceria: {
    id: 'ceria',
    label: 'Ceria',
    emoji: '😄',
    color: '#86efac',
    tone: 'positif',
    note: 'Kamar & kosan terasa nyaman, penghuni betah dan ramah.',
  },
  tenang: {
    id: 'tenang',
    label: 'Tenang',
    emoji: '🙂',
    color: '#cbd5e1',
    tone: 'netral',
    note: 'Tidak ada masalah besar; penghuni santai seperti biasa.',
  },
  lelah: {
    id: 'lelah',
    label: 'Lelah',
    emoji: '😴',
    color: '#fcd34d',
    tone: 'netral',
    note: 'Penghuni capek — jam padat, cuaca kurang enak, atau kamar kurang sejuk.',
  },
  kesal: {
    id: 'kesal',
    label: 'Kesal',
    emoji: '😤',
    color: '#fdba74',
    tone: 'negatif',
    note: 'Ada yang mengganggu: kerusakan, sampah, atau tetangga yang berisik.',
  },
  kecewa: {
    id: 'kecewa',
    label: 'Kecewa',
    emoji: '😞',
    color: '#fca5a5',
    tone: 'negatif',
    note: 'Penghuni kecewa berat — banyak masalah menumpuk & kepuasan rendah.',
  },
};

export const TENANT_MOOD_IDS: readonly TenantMoodId[] = ['ceria', 'tenang', 'lelah', 'kesal', 'kecewa'];

/** Ambang batas mood dari total skor kondisi (lihat `resolveTenantMood`). */
export const MOOD_THRESHOLDS = {
  ceria: 3,
  tenang: 0.5,
  lelah: -2,
  kesal: -5,
} as const;

/** Kepuasan netral (sama dengan default `TenantData.satisfaction`). */
export const MOOD_NEUTRAL_SATISFACTION = 74;
/** Kondisi furnitur di bawah ini dianggap mulai rusak & mengganggu penghuni. */
export const MOOD_BROKEN_CONDITION = 40;
/** Jumlah tumpukan sampah halaman yang mulai membuat kos terasa kotor. */
export const MOOD_DIRTY_YARD_THRESHOLD = 3;

export interface TenantMoodInput {
  readonly room: RoomState;
  /** Jumlah tumpukan sampah aktif di depan kamar penghuni ini. */
  readonly trashAtRoom: number;
  /** Jumlah seluruh tumpukan sampah aktif di halaman/teras. */
  readonly yardTrashCount: number;
  readonly wifiBroken: boolean;
  readonly weather?: GameState['weather'];
  readonly hour: number;
  readonly neighbourRelation: 'harmony' | 'clash' | 'neutral';
  readonly hasLuxuryYard: boolean;
}

export interface TenantMoodResult {
  readonly mood: TenantMoodLook;
  readonly score: number;
  /** Alasan terpenting (maks 3), untuk baris info di dialog & audit. */
  readonly reasons: readonly string[];
  readonly key: string;
}

/** Furnitur terpasang yang kondisinya sudah di bawah 40% (belum tentu rusak total). */
export function countWornFurniture(room: RoomState): number {
  const conditions = room.furnitureCondition;
  if (!conditions) return 0;
  let worn = 0;
  for (const id of Object.keys(conditions) as (keyof typeof conditions)[]) {
    if (!room.furniture[id]) continue;
    const value = conditions[id];
    if (typeof value === 'number' && value < MOOD_BROKEN_CONDITION) worn += 1;
  }
  return worn;
}

function pushUnique(list: string[], text: string, max = 3): void {
  if (list.length >= max) return;
  if (list.includes(text)) return;
  list.push(text);
}

/** Hitung mood satu penghuni dari kondisi kamar & kosan (nilai ±kecil, tanpa acak). */
export function resolveTenantMood(input: TenantMoodInput): TenantMoodResult {
  const { room } = input;
  const tenant = room.tenant;
  const reasons: string[] = [];
  let score = 0;

  if (!tenant) {
    return {
      mood: TENANT_MOODS.tenang,
      score: 0,
      reasons: ['Kamar kosong — belum ada penghuni yang bisa menilai suasana.'],
      key: 'mood:empty',
    };
  }

  const satisfaction = tenant.satisfaction ?? MOOD_NEUTRAL_SATISFACTION;
  score += Math.max(-4, Math.min(2.5, (satisfaction - MOOD_NEUTRAL_SATISFACTION) / 10));
  if (satisfaction < 50) pushUnique(reasons, `kepuasan rendah (${satisfaction}%)`);
  else if (satisfaction >= 85) pushUnique(reasons, `kepuasan tinggi (${satisfaction}%)`);

  if (tenant.complaint && !tenant.complaint.resolved) {
    score -= 3;
    pushUnique(reasons, 'keluhan belum ditangani');
  }
  if (room.lampBroken) {
    score -= 2;
    pushUnique(reasons, 'lampu kamar mati');
  }
  const worn = countWornFurniture(room);
  if (worn > 0) {
    score -= Math.min(3, worn * 1.5);
    pushUnique(reasons, `${worn} furnitur mulai rusak`);
  }
  if (input.trashAtRoom > 0) {
    score -= 2;
    pushUnique(reasons, 'sampah menumpuk di depan kamar');
  } else if (input.yardTrashCount >= MOOD_DIRTY_YARD_THRESHOLD) {
    score -= 1;
    pushUnique(reasons, 'halaman kosan kotor');
  }
  if (input.wifiBroken) {
    const sensitive = Boolean(tenant.wifiSensitive);
    score -= sensitive ? 2 : 0.5;
    pushUnique(reasons, sensitive ? 'WiFi lemot & dia butuh internet' : 'WiFi kosan bermasalah');
  }
  if (input.neighbourRelation === 'harmony') {
    score += 1.5;
    pushUnique(reasons, 'akur dengan tetangga kamar');
  } else if (input.neighbourRelation === 'clash') {
    score -= 1.5;
    pushUnique(reasons, 'gesekan dengan tetangga kamar');
  }
  if (input.hasLuxuryYard) {
    score += 1;
    pushUnique(reasons, 'taman & kolam mewah bikin betah');
  }
  if (room.furniture.ac) {
    score += 1;
    pushUnique(reasons, 'kamar sejuk karena AC');
  }
  if (input.weather === 'rain' || input.weather === 'snow') {
    score -= 1;
    pushUnique(reasons, input.weather === 'rain' ? 'hujan bikin lembap' : 'dinginnya salju menyengat');
  }
  if (input.hour >= 20.5 || input.hour < 6.5) {
    score -= 1.5;
    pushUnique(reasons, 'sudah larut & badan capek');
  } else if (input.hour >= 12 && input.hour < 15 && satisfaction < 60) {
    score -= 0.5;
    pushUnique(reasons, 'siang gerah tanpa istirahat');
  }

  const rounded = Math.round(score * 10) / 10;
  const mood =
    rounded >= MOOD_THRESHOLDS.ceria
      ? TENANT_MOODS.ceria
      : rounded >= MOOD_THRESHOLDS.tenang
        ? TENANT_MOODS.tenang
        : rounded >= MOOD_THRESHOLDS.lelah
          ? TENANT_MOODS.lelah
          : rounded >= MOOD_THRESHOLDS.kesal
            ? TENANT_MOODS.kesal
            : TENANT_MOODS.kecewa;

  if (reasons.length === 0) reasons.push('kondisi kamar & kosan wajar');
  return {
    mood,
    score: rounded,
    reasons,
    key: `mood:${tenant.name}:${room.id}:${mood.id}:${rounded}`,
  };
}

/** Hitung mood penghuni sebuah kamar langsung dari state permainan. */
export function resolveTenantMoodForRoom(state: GameState, roomIndex: number): TenantMoodResult {
  const room = state.rooms?.[roomIndex];
  if (!room) {
    return { mood: TENANT_MOODS.tenang, score: 0, reasons: ['Kamar tidak ditemukan.'], key: 'mood:none' };
  }
  const trash = state.trashSpots ?? [];
  let trashAtRoom = 0;
  let yardTrashCount = 0;
  for (const spot of trash) {
    if (!spot.active) continue;
    yardTrashCount += 1;
    if (spot.roomIndex === roomIndex) trashAtRoom += 1;
  }
  const chemistry = getRoomChemistrySummary(state.rooms ?? [], room.id);
  const relation: TenantMoodInput['neighbourRelation'] = chemistry.hasClash
    ? 'clash'
    : chemistry.hasHarmony
      ? 'harmony'
      : 'neutral';
  return resolveTenantMood({
    room,
    trashAtRoom,
    yardTrashCount,
    wifiBroken: Boolean(state.wifiBroken),
    weather: state.weather,
    hour: state.timeOfDay ?? 8,
    neighbourRelation: relation,
    hasLuxuryYard: Boolean(state.upgrades?.taman_mewah || state.upgrades?.kolam_mewah),
  });
}

/** Baris ringkas mood untuk baris info dialog penghuni. */
export function describeTenantMoodLine(result: TenantMoodResult): string {
  const reason = result.reasons[0] ?? 'kondisi wajar';
  return `${result.mood.emoji} Suasana: ${result.mood.label} — ${reason}`;
}

// ── 6.5.2: kalimat sapaan per suasana hati ───────────────────────────────────

const MOOD_LINES: Readonly<Record<TenantMoodId, readonly string[]>> = {
  ceria: [
    'Juragan! Kamar saya adem banget hari ini, betah banget lama-lama di sini 😊',
    'Makasih ya Juragan, kosan makin nyaman. Saya sampai malas keluar kamar!',
    'Suasananya enak banget, Juragan. Belajar & kerja jadi semangat terus!',
  ],
  tenang: [
    'Eh Juragan, mampir ya? Kamar saya baik-baik aja kok.',
    'Tadi pagi saya rapikan kamar, sekarang enak dipakai santai. Ada perlu apa, Juragan?',
    'Biasa aja sih Juragan, tapi kosan ini memang bikin betah.',
  ],
  lelah: [
    'Aduh Juragan, maaf kalau saya kelihatan capek — hari ini padat banget.',
    'Saya baru balik, badan pegel semua. Pengen rebahan dulu sebentar ya.',
    'Lagi banyak kerjaan Juragan, tapi tenang, kamar tetap saya jaga.',
  ],
  kesal: [
    'Juragan, saya agak kesal nih — ada yang kurang beres di kamar atau halaman.',
    'Hmm, saya kurang nyaman belakangan ini. Boleh dibantu cek, Juragan?',
    'Sebenarnya betah, tapi kalau begini terus saya jadi mikir ulang, Juragan.',
  ],
  kecewa: [
    'Juragan... saya kecewa. Sudah lama saya berharap kamar ini dibereskan.',
    'Saya nggak mau ngomel, tapi keadaan begini bikin saya kepikiran pindah.',
    'Kalau boleh jujur, saya sedih lihat kamar & kosan begini terus.',
  ],
};

/** Kumpulan kalimat sapaan untuk satu suasana hati (dipakai dengan rotasi anti-ulang). */
export function tenantMoodLines(mood: TenantMoodId): readonly string[] {
  return MOOD_LINES[mood];
}
