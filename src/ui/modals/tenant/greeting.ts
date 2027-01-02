import { getCalendarDateNumber, getTenantBirthdayDate } from '../../../story/socialLifeEvents.ts';
import { favoriteRecipe } from '../../../game/core/homeCooking.ts';
import type { GameState, RoomState } from '../../../types.ts';
import { formatRp as formatRupiah } from '../../../data/data.ts';
import {
  computeRemainingCycleDue,
  getContractPeriodText,
} from '../../../game/economy/rentContracts.ts';
import { TRAIT_LABELS } from '../../../story/traits.ts';
import { describeTenantLoyaltyLine } from '../../../game/tenant/tenantLoyalty.ts';
import { describeTenantRoutine, getTenantRoutineProfile } from '../../../game/tenant/tenantPersonality.ts';
import {
  getTenantDecisionMemory,
  evaluateTenantStayReasons,
} from '../../../game/tenant/tenantMemory.ts';
import { getTenantNegotiationInsight } from '../../../game/tenant/tenantSocialAudit.ts';
import {
  type TenantMoodId,
  describeTenantMoodLine,
  resolveTenantMoodForRoom,
} from '../../../game/tenant/tenantMood.ts';
import {
  getRecentTenantLines,
  pickRotatingLine,
  tenantLineMemoryKey,
  tenantLineSeed,
} from '../../../game/tenant/tenantDialogueRotation.ts';
import { contextualTenantLines } from '../../../game/tenant/tenantGreetingContext.ts';
import type { Tenant } from './context.ts';

const DECISION_REPLIES: Partial<Record<import('../../../game/tenant/tenantLoyalty.ts').TenantDecisionKind, string>> = {
  kasih_tempo: 'Makasih sudah kasih waktu tambahan, Juragan. Saya jadi bisa atur uang dulu.',
  tagih_penuh: 'Kemarin harus bayar penuh, jadi saya mesti lebih hemat minggu ini.',
  turunkan_tarif: 'Sejak sewanya turun, saya bisa sisihkan uang buat kebutuhan lain.',
  naikkan_tarif: 'Saya masih hitung anggaran buat tarif baru, Juragan.',
  selesaikan_keluhan: 'Makasih sudah menangani keluhan saya. Kamar ini jadi lebih nyaman.',
  abaikan_keluhan: 'Kalau ada masalah lagi, semoga kali ini bisa langsung ditangani ya.',
};

type MoodTone = 'happy' | 'neutral' | 'sad';
type TimeBand = 'pagi' | 'siang' | 'sore' | 'malam';

const recentGreetingByTenant = new Map<string, string>();

function timeBand(hour: number): TimeBand {
  if (hour < 11) return 'pagi';
  if (hour < 15) return 'siang';
  if (hour < 18.5) return 'sore';
  return 'malam';
}

function moodTone(sat: number): MoodTone {
  if (sat > 75) return 'happy';
  if (sat > 45) return 'neutral';
  return 'sad';
}

function weatherLine(weather: GameState['weather'] | undefined): string {
  if (weather === 'rain') return 'Hujan gini enak istirahat di kamar sebentar.';
  if (weather === 'cloudy') return 'Langit mendung, sepertinya sebentar lagi hujan.';
  return '';
}

function professionLine(t: Tenant, band: TimeBand): string {
  const arch = t.archetype;
  if (arch === 'mahasiswa') {
    if (band === 'pagi') return 'Saya lagi siap-siap kuliah, tapi sempat ngobrol sebentar.';
    if (band === 'malam') return 'Baru kelar belajar, kepala masih penuh materi.';
    return 'Lagi sela kuliah, sekalian istirahat bentar.';
  }
  if (arch === 'karyawan') {
    if (band === 'pagi') return 'Sebentar lagi berangkat kerja, semoga macetnya ramah.';
    if (band === 'malam') return 'Baru pulang kerja, capek tapi lega.';
    return 'Lagi istirahat sebentar sebelum lanjut aktivitas.';
  }
  if (arch === 'wfh' || arch === 'desainer' || arch === 'kreator') {
    if (band === 'siang') return 'Lagi jeda kerja sebentar, biar mata nggak capek.';
    if (band === 'malam') return 'Baru kelar beresin kerjaan dari kamar.';
    return 'Lagi ngatur ritme kerja biar tetap rapi.';
  }
  if (arch === 'gamer') {
    if (band === 'malam') return 'Baru selesai mabar, suara saya sudah saya kecilkan kok.';
    return 'Lagi istirahat dulu, nanti lanjut main santai.';
  }
  if (arch === 'anak_rantau') {
    if (band === 'pagi') return 'Pagi ini lagi kangen rumah, tapi kos ini bikin nyaman.';
    return 'Lagi ngatur kebutuhan harian biar hemat.';
  }
  return 'Lagi santai sebentar di kos.';
}

function personalityLine(t: Tenant, mood: MoodTone): string {
  const trait = t.trait;
  if (trait === 'ramah') return mood === 'sad' ? 'Saya lagi kurang enak, tapi tetap mau ngobrol baik-baik.' : 'Senang bisa ngobrol, Juragan. Ada yang bisa saya bantu?';
  if (trait === 'rapi') return mood === 'sad' ? 'Saya cuma pengin kamar tetap rapi dan tenang dulu.' : 'Kamar sudah saya rapikan, jadi enak buat istirahat.';
  if (trait === 'jorok') return mood === 'sad' ? 'Saya akui kamar saya lagi berantakan, nanti saya beresin.' : 'Nanti saya beresin kamar lagi, tadi sempat buru-buru.';
  if (trait === 'berisik') return mood === 'sad' ? 'Kalau saya tadi keganggu suasana, maaf ya, Juragan.' : 'Saya jaga suara kok, lagi pengin santai aja.';
  if (trait === 'pelit') return mood === 'sad' ? 'Saya lagi hitung pengeluaran, jadi agak sensitif soal biaya.' : 'Saya lagi ngatur pengeluaran, tapi masih betah kok di sini.';
  return mood === 'sad' ? 'Saya lagi kurang mood, tapi bisa diajak bicara.' : 'Sejauh ini aman, Juragan.';
}

function activityLine(t: Tenant, band: TimeBand): string {
  if (t.activity === 'sleeping') return 'Saya lagi pengin istirahat dulu.';
  if (t.activity === 'out') return 'Saya lagi di luar sebentar, nanti balik ke kos.';
  if (t.activity === 'shopping_kios') return 'Habis belanja kebutuhan kecil dulu.';
  if (t.activity === 'waiting_ojol') return 'Lagi nunggu pesanan datang.';
  if (t.activity === 'garden_bench' || t.activity === 'chatting_yard' || t.activity === 'strolling_yard') {
    return band === 'malam' ? 'Tadi duduk-duduk sebentar cari angin malam.' : 'Tadi santai sebentar di halaman biar segar.';
  }
  return '';
}

function hashText(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return h;
}

function pickNonRepeating(key: string, options: string[]): string {
  const clean = options.map((s) => s.trim()).filter(Boolean);
  if (clean.length === 0) return 'Ada apa, Juragan?';
  const last = recentGreetingByTenant.get(key);
  const pool = clean.length > 1 ? clean.filter((s) => s !== last) : clean;
  const picked = pool[(Math.abs(hashText(key + '|' + (last ?? ''))) + pool.length) % pool.length] ?? clean[0];
  recentGreetingByTenant.set(key, picked);
  if (recentGreetingByTenant.size > 48) recentGreetingByTenant.delete(recentGreetingByTenant.keys().next().value!);
  return picked;
}

function extraGreetingLine(st: GameState, room: RoomState, t: Tenant, sat: number): string {
  if (t.moveOutOnCycleEnd) return 'Saya ingat, saya sudah pamit selesai siklus ini. Saya cuma mau ngobrol sebentar.';
  if (t.rentStatus === 'late') return 'Saya tahu sewa saya lagi telat. Maaf ya, saya lagi atur uangnya dulu.';
  if (room.lampBroken) return 'Lampu kamar saya lagi bermasalah. Kalau sempat, tolong dicek ya, Juragan.';
  const memory = getTenantDecisionMemory(st, room.id, t.name);
  if (memory.lastKind) return DECISION_REPLIES[memory.lastKind] ?? '';
  if (sat < 45) return 'Akhir-akhir ini saya kurang nyaman, tapi saya masih mau coba ngobrol baik-baik dulu.';
  if (sat > 82) return 'Sejauh ini saya betah di sini. Makasih sudah jagain kosnya.';
  return '';
}

/** Warna terang untuk teks info di kotak dialog gelap. */
const DIALOGUE_TRAIT_COLORS: Record<string, string> = {
  '#0284c7': '#7dd3fc',
  '#b45309': '#fcd34d',
  '#dc2626': '#fca5a5',
  '#7c3aed': '#c4b5fd',
  '#15803d': '#86efac',
};

// Rincian biaya, target dan pesan asli tetap tersedia di panel keluhan.
const complaintLines: Partial<Record<NonNullable<Tenant['complaint']>['kind'], string>> = {
  mati_lampu: 'Lampu kamar saya mati, Juragan. Tadi cari charger sampai pakai senter HP. Bisa tolong dicek?',
  plafon_rusak: 'Juragan, plafon kamar saya retak. Kalau hujan, airnya menetes sampai ke lantai. Bisa minta tolong?',
  atap_bocor: 'Juragan, atap kamar saya bocor. Sudah saya tadahi pakai ember. Bisa tolong dicek?',
  pipa_bocor: 'Juragan, pipanya bocor. Lantainya jadi licin. Bisa dibantu perbaiki?',
  ac_bocor: 'Juragan, air dari AC menetes terus. Barang di bawahnya sudah saya geser. Bisa panggil teknisi?',
  ac: 'Siang-siang kamar saya gerah, Juragan. Boleh pasang AC? Saya siap kalau sewanya naik.',
  kasur_mewah: 'Juragan, boleh ganti kasur saya ke springbed? Saya siap kalau sewanya ikut naik.',
  wifi_pro: 'Juragan, kalau ramai yang pakai, WiFi sering tersendat. Bisa kita ganti ke WiFi Fiber 100 Mbps?',
  rak_sepatu: 'Tadi saya hampir salah ambil sandal lagi, Juragan. Boleh pasang rak sepatu bersama di teras?',
};

/** Kalimat pembuka penghuni dan baris info kamar (sewa, sifat, kepuasan, aktivitas). */
export function tenantGreeting(
  st: GameState,
  room: RoomState,
  t: Tenant,
  rent: number
): { text: string; metaHtml: string; lineKey: string; moodId: TenantMoodId; line: string } {
  const sat = Math.round(t.satisfaction ?? 74);

  const activityLabels: Record<string, string> = {
    in_room: 'Sedang di kamar',
    sleeping: 'Sedang tertidur pulas (Zzz)',
    out: 'Sedang keluar kos (Kuliah / Kerja)',
    garden_bench: 'Sedang duduk santai di kursi taman kolam mini',
    waiting_ojol: 'Menunggu pesanan Ojol di gerbang depan',
    shopping_kios: 'Sedang belanja / jajan di kios usaha sebelah',
    chatting_yard: 'Sedang ngobrol santai bareng anak kos di halaman',
    strolling_yard: 'Sedang jalan-jalan santai di halaman kos',
  };
  const actText = activityLabels[t.activity || 'in_room'] || 'Sedang di kamar';
  const periodText = getContractPeriodText(t.contractType);
  const partialPaid = Math.max(0, t.partialRentPaid ?? 0);
  const remainingDue = computeRemainingCycleDue(rent, partialPaid);
  const partialNote = partialPaid > 0 ? ` (sisa ${formatRupiah(remainingDue)})` : '';
  const memory = getTenantDecisionMemory(st, room.id, t.name);
  const recent = memory.lastDay !== null && st.day >= memory.lastDay && st.day - memory.lastDay < 3;
  const reply = recent && memory.lastKind ? DECISION_REPLIES[memory.lastKind] : undefined;
  // 6.5.2 & 6.5.7: suasana hati dari kondisi nyata + kalimat yang tidak berulang.
  const mood = resolveTenantMoodForRoom(st, Math.max(0, st.rooms.findIndex((candidate) => candidate.id === room.id)));
  const lineKey = tenantLineMemoryKey(room.id, t.name);
  const moodLine = pickRotatingLine(
    contextualTenantLines(t, mood.mood, st.timeOfDay ?? 8, st.weather),
    tenantLineSeed(t.name, st.day, st.timeOfDay ?? 8),
    getRecentTenantLines(st, lineKey)
  );
  let text = '';
  if (t.rentStatus === 'due') {
    text = `"Juragan, ini ${partialPaid > 0 ? 'sisa ' : ''}sewa untuk ${periodText}, ${formatRupiah(remainingDue)}. Tolong dicek, ya."`;
  } else if (t.rentStatus === 'late') {
    text = `"Maaf, Juragan. Saya sudah nunggak sewa ${Math.max(1, t.missedPayments)} hari. ${t.excuse}"`;
  } else if (t.complaint && !t.complaint.resolved) {
    text = `"${complaintLines[t.complaint.kind] ?? t.complaint.message}"`;
  } else if (st.wifiBroken && t.wifiSensitive) {
    text = '"Juragan, lampu WiFi di teras merah. Boleh minta tolong restart routernya?"';
  } else if (room.lampBroken) {
    text = '"Lampu kamar saya mati, Juragan. Tadi cari charger sampai pakai senter HP. Bisa tolong dicek?"';
  } else if (getTenantBirthdayDate(t) === getCalendarDateNumber(st.day)) {
    const meal = favoriteRecipe(t).name;
    text = t.lastFavoriteMealDay === st.day
      ? `“${meal} pas ulang tahunku! Rasanya kayak dirayain di rumah. Makasih, Juragan.”`
      : `“Hari ini ulang tahunku, Juragan. Jadi kangen ${meal.toLowerCase()} buatan rumah.”`;
  } else if (t.lastFavoriteMealDay === st.day || t.lastFavoriteMealDay === st.day - 1) {
    const meal = favoriteRecipe(t).name;
    text = sat < 45 ? '“Makasih sudah masak ' + meal + '. Saya masih kurang nyaman di sini, boleh cerita?”'
      : (t.loyalty ?? 0) >= 70 ? '“' + meal + ' lagi kapan, Juragan? Kalau ada lagi, saya mau ikut makan bareng.”'
      : '“' + meal + ' itu kesukaan saya. Makasih sudah berbagi, Juragan!”';
  } else if (reply) {
    text = '“' + reply + '”';
  } else {
    text = '“' + moodLine + '”';
  }

  const traitInfo = TRAIT_LABELS[t.trait ?? 'ramah'];
  const traitColor = DIALOGUE_TRAIT_COLORS[traitInfo.color] ?? '#fde68a';
  let metaHtml = `<b>Kamar ${room.id}</b> &bull; Sewa <b>${formatRupiah(rent)}/${periodText}</b>${partialNote} &bull; Sifat: <b style="color:${traitColor};">${traitInfo.label}</b> &bull; Kepuasan: <b>${sat}%</b> &bull; ${actText}`;
  metaHtml += `<br/><b style="color:#5eead4;">${describeTenantLoyaltyLine(st, room.id, t)}</b>`;
  // 6.5.2: suasana hati dari kondisi nyata (kamar, kebersihan, cuaca, jam, tetangga).
  metaHtml += `<br/><span style="font-size:10px;color:${mood.mood.color};">${describeTenantMoodLine(mood)}</span>`;
  // C-22: rutinitas harian mengikuti profesi & sifat penghuni.
  metaHtml += `<br/><span style="font-size:10px;color:#cbd5e1;">${describeTenantRoutine(t)}</span>`;
  const memoryLine = memory.line;
  if (memoryLine) metaHtml += `<br/><span style="font-size:10px;color:#c4b5fd;">${memoryLine}</span>`;
  const stayRow = evaluateTenantStayReasons(st, room.id).rows[0];
  if (stayRow) {
    metaHtml += `<br/><span style="font-size:10px;color:${stayRow.verdict === 'betah' ? '#86efac' : stayRow.verdict === 'ragu' ? '#fcd34d' : '#fca5a5'};">🏠 ${stayRow.summary} ${stayRow.factors.slice(0, 2).join(' · ')}</span>`;
  }
  if (t.rentNegotiation || t.rentStatus === 'late') {
    const nego = getTenantNegotiationInsight(st, room.id);
    if (nego) metaHtml += `<br/><span style="font-size:10px;color:#5eead4;">${nego.line}</span>`;
  }
  return { text, metaHtml, lineKey, moodId: mood.mood.id, line: text === "“" + moodLine + "”" ? moodLine : "" };
}
