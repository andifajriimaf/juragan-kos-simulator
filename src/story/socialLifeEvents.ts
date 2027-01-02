// Paket sosial & slice-of-life (#33 Referensi Teman, #38 Ulang Tahun Penghuni & NPC,
// #41 Kabar & Oleh-Oleh Alumni, & #43 Koran RT 04 Akhir Musim).
// Pure logic (tanpa DOM / Three.js), 100% kompatibel save lama.

import type { GameState, GardenCropId, TenantData } from '../types.ts';
import { formatRp, generateProspectiveTenant } from '../data/data.ts';
import { DAYS_PER_SEASON, getSeasonForDay, type SeasonMeta } from '../game/core/seasons.ts';
import { getHighestAvailableRoomClass } from '../game/economy/roomRent.ts';
import { getHeartLevel, getNpcAffinity, getTenantAffinityKey, type AffinityKey, type VillageNpcId } from './friendship.ts';
import { escapeHtml } from '../ui/html.ts';
import { rivalrySettled } from './rivalContinuity.ts';
import { ensureStoryProgress, getRivalStats } from './story.ts';

// ─────────────────────────────────────────────────────────────────────────────
// #33 — Jalur Referensi Teman Penghuni Puas (kepuasan >= 85% & hati >= 3)
// ─────────────────────────────────────────────────────────────────────────────

export interface TenantReferralResult {
  readonly triggered: boolean;
  readonly referrerName?: string;
  readonly referrerRoomId?: number;
  readonly prospect?: TenantData;
  readonly waMessage?: string;
}

/**
 * Cek apakah ada penghuni kos yang sangat puas (>=85%) & dekat (>=3 ♥) untuk merekomendasikan
 * teman sekampus/sekantor via WA saat ada kamar kosong (cooldown 5 hari).
 */
export function tryCreateTenantReferralProspect(
  state: GameState,
  availableRents: number[],
  existingNames: Iterable<string>
): TenantReferralResult {
  const hasEmptyRoom = state.rooms.some((r) => !r.tenant);
  if (!hasEmptyRoom || state.prospectiveTenant) return { triggered: false };

  const sp = ensureStoryProgress(state);
  const lastDay = sp.lastReferralDay ?? -99;
  if (state.day - lastDay < 5) return { triggered: false };

  // Bayu brings one campus friend after his final chapter, even without three hearts.
  const ambassador = !state.testMode && sp.lastKosMomentDay !== state.day && sp.bayuReferralDay === undefined && state.rooms.find(({ tenant }) =>
    tenant?.storyArcId === 'bayu' && tenant.storyArcDone && !tenant.storyArcFailed &&
    (tenant.satisfaction ?? 75) >= 60 && !tenant.moveOutOnCycleEnd &&
    (tenant.letterDueDay === undefined || state.day >= tenant.letterDueDay));
  const eligibleRoom = ambassador || state.rooms.find((r) => {
    if (!r.tenant) return false;
    const sat = r.tenant.satisfaction ?? 75;
    if (sat < 85) return false;
    const moveInDay = r.tenant.movedInDay ?? state.day - (r.tenant.daysStayed ?? 0);
    const socialKeyDay = state.day - (r.tenant.daysStayed ?? 0);
    const pts = Math.max(
      getNpcAffinity(state, getTenantAffinityKey(r.tenant.name, r.id, moveInDay)),
      getNpcAffinity(state, getTenantAffinityKey(r.tenant.name, r.id, socialKeyDay)),
      getNpcAffinity(state, getTenantAffinityKey(r.tenant.name)),
      getNpcAffinity(state, `tenant:${r.tenant.name}`)
    );
    return getHeartLevel(pts) >= 3;
  });
  if (!eligibleRoom || !eligibleRoom.tenant) return { triggered: false };

  const referrer = eligibleRoom.tenant;
  const hasACRoom = state.rooms.some((r) => !r.tenant && Boolean(r.furniture.ac));
  const bestClass = getHighestAvailableRoomClass(state.rooms);
  const prospect = generateProspectiveTenant(hasACRoom, availableRents, existingNames, bestClass);
  prospect.referredByName = referrer.name;
  // Bonus kepuasan awal +10% karena direkomendasikan teman sendiri
  prospect.satisfaction = Math.min(100, Math.round((prospect.satisfaction ?? 76) + 10));
  sp.lastReferralDay = state.day;
  if (ambassador) sp.bayuReferralDay = state.day;

  const waMessage = ambassador
    ? `Juragan, ingat lomba kampus kemarin? Temanku ${prospect.name} penasaran sama kos kita. Sudah di gerbang, lho!`
    : `Juragan! Aku baru cerita ke temanku (${prospect.name}) betapa nyamannya ngekos di sini. ` +
    `Dia tertarik banget dan sudah mampir di gerbang hari ini (kepuasan awal +10% lho)!`;

  return {
    triggered: true,
    referrerName: referrer.name,
    referrerRoomId: eligibleRoom.id,
    prospect,
    waMessage,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// #38 — Hari Ulang Tahun Penghuni & Warga RT 04
// ─────────────────────────────────────────────────────────────────────────────

export interface BirthdayEntry {
  readonly roomId?: number;
  readonly key: AffinityKey;
  readonly name: string;
  readonly role: string;
  readonly dateInMonth: number; // 1..30
}

export const VILLAGE_NPC_BIRTHDAYS: readonly BirthdayEntry[] = [
  { key: 'bu_dewi', name: 'Bu Dewi', role: 'Warung Pecel RT 04', dateInMonth: 5 },
  { key: 'kang_ujang', name: 'Kang Ujang', role: 'Staf Kebersihan Kos', dateInMonth: 12 },
  { key: 'mbak_rini', name: 'Mbak Rini', role: 'Staf Laundry Kos', dateInMonth: 19 },
  { key: 'pak_rt', name: 'Pak RT Hendra', role: 'Ketua RT 04', dateInMonth: 26 },
];

/** Tanggal ulang tahun deterministik (1..30) untuk penghuni kos agar save lama juga punya tanggal lahir tetap. */
export function getTenantBirthdayDate(tenant: Pick<TenantData, 'name' | 'birthdayDate'>): number {
  if (typeof tenant.birthdayDate === 'number' && tenant.birthdayDate >= 1 && tenant.birthdayDate <= 30) {
    return Math.floor(tenant.birthdayDate);
  }
  let hash = 0;
  for (let i = 0; i < tenant.name.length; i++) {
    hash = (hash * 31 + tenant.name.charCodeAt(i)) >>> 0;
  }
  // Hindari tabrakan dengan tanggal ulang tahun 4 warga tetap (5, 12, 19, 26)
  const reserved = new Set([5, 12, 19, 26]);
  let date = (hash % 30) + 1;
  while (reserved.has(date)) {
    date = (date % 30) + 1;
  }
  return date;
}

/** Tanggal kalender (1..30) untuk hari permainan ke-`day`. */
export function getCalendarDateNumber(day: number): number {
  return ((Math.max(1, Math.floor(day)) - 1) % 30) + 1;
}

/** Daftar semua ulang tahun (warga RT 04 + penghuni aktif) pada tanggal 1..30 tertentu. */
type BirthdayState = Partial<Pick<GameState, 'rooms' | 'staffHired' | 'laundryStaffHired' | 'sideBusiness'>>;

export function getBirthdaysForDate(state: BirthdayState, dateInMonth: number): BirthdayEntry[] {
  const result: BirthdayEntry[] = [];
  for (const npc of VILLAGE_NPC_BIRTHDAYS) {
    if (npc.dateInMonth !== dateInMonth) continue;
    if (npc.key === 'kang_ujang' && !state.staffHired) continue;
    if (npc.key === 'mbak_rini' && !(state.laundryStaffHired && state.sideBusiness === 'laundry')) continue;
    result.push(npc);
  }
  for (const room of state.rooms ?? []) {
    if (!room.tenant) continue;
    const bDate = getTenantBirthdayDate(room.tenant);
    if (bDate === dateInMonth) {
      result.push({
        roomId: room.id,
        key: `tenant:${room.tenant.name}`,
        name: room.tenant.name,
        role: `Penghuni Kamar ${room.id}`,
        dateInMonth: bDate,
      });
    }
  }
  return result;
}

/** Cek apakah hari ini (`state.day`) adalah hari ulang tahun NPC/penghuni dengan `key` tertentu. */
export function isNpcBirthdayToday(state: BirthdayState & Pick<GameState, 'day'>, key: AffinityKey): boolean {
  const todayDate = getCalendarDateNumber(state.day);
  const normKey = key.trim().toLowerCase();
  return getBirthdaysForDate(state, todayDate).some(
    (b) => b.key === key || normKey.endsWith(`:${b.name.trim().toLowerCase()}`)
  );
}

/** Catat kenangan ulang tahun ke Album RT 04 (mengembalikan true jika baru dicatat). */
export function recordBirthdayMemory(state: GameState, key: AffinityKey, npcName: string): boolean {
  const sp = ensureStoryProgress(state);
  if (!sp.birthdayMemories) sp.birthdayMemories = [];
  const todayDate = getCalendarDateNumber(state.day);
  const entry = `${npcName} (Tgl ${todayDate})`;
  const keyTag = `${key}:${todayDate}`;
  if (sp.birthdayMemories.includes(entry) || sp.birthdayMemories.includes(keyTag)) {
    return false;
  }
  sp.birthdayMemories.push(entry);
  return true;
}

/** Pesan balasan WA spesial saat Juragan memberi bingkisan tepat di hari ulang tahun NPC/penghuni. */
export function buildBirthdayWaReply(npcName: string, isVillageNpc: boolean, kosName = ''): string {
  if (isVillageNpc) {
    return `🎂 Terima kasih banyak ya Juragan sudah ingat ulang tahun ${npcName} hari ini! Bingkisannya spesial banget — semoga ${kosName.trim() || 'kos Juragan'} makin berkah & ramai selalu!`;
  }
  return `🎂 Wah, terharu banget Juragan ingat ulang tahunku hari ini! Terima kasih bingkisannya ya, foto kenangannya langsung kusimpan di Album RT 04!`;
}

/** Nama tampilan NPC warga dari VillageNpcId. */
export function getVillageNpcDisplayName(npcId: VillageNpcId): string {
  return VILLAGE_NPC_BIRTHDAYS.find((v) => v.key === npcId)?.name ?? npcId;
}

// ─────────────────────────────────────────────────────────────────────────────
// #41 — Kabar & Oleh-Oleh Alumni KosKita
// ─────────────────────────────────────────────────────────────────────────────

export interface AlumniGiftEventResult {
  readonly triggered: boolean;
  readonly alumniName?: string;
  readonly kind?: 'tip_money' | 'rare_seeds' | 'five_star_review' | 'kunjungan_alumni';
  readonly waMessage?: string;
  readonly moneyDelta?: number;
  readonly ratingDelta?: number;
  readonly seedCropId?: GardenCropId;
  readonly seedQty?: number;
  readonly summaryLine?: string;
}

const ALUMNI_SEED_POOL: readonly GardenCropId[] = ['jagung', 'sawi', 'wortel', 'cabai'];

/**
 * Penghuni alumni yang sudah lulus/pindah sesekali mengirim WA kabar sukses + oleh-oleh
 * (tip terima kasih, bibit musiman langka, atau testimoni bintang 5 yang menaikkan rating).
 * Cooldown 6 hari; hanya aktif jika sudah ada minimal 1 alumni.
 */
export function tryTriggerAlumniGiftEvent(
  state: GameState,
  rng: () => number = Math.random
): AlumniGiftEventResult {
  const sp = ensureStoryProgress(state);
  if (state.testMode) return { triggered: false };
  const alumniList = (sp.alumni ?? []).filter((a) => (a.relationship ?? 65) >= 50);
  if (alumniList.length === 0) return { triggered: false };

  const lastDay = sp.lastAlumniGiftDay ?? -99;
  if (state.day - lastDay < 6) return { triggered: false };
  if (rng() > 0.45) return { triggered: false };

  const alumni = alumniList[Math.floor(rng() * alumniList.length) % alumniList.length];
  sp.lastAlumniGiftDay = state.day;

  const roll = rng();
  if (roll < 0.34) {
    const tip = 120_000;
    state.money += tip;
    state.totalEarned += tip;
    return {
      triggered: true,
      alumniName: alumni.name,
      kind: 'tip_money',
      moneyDelta: tip,
      waMessage: `Halo Juragan! Ini ${alumni.name}, eks Kamar ${alumni.roomId}. Alhamdulillah sekarang sudah diterima kerja tetap! Aku kirim sedikit oleh-oleh syukuran ${formatRp(tip)} ya, makasih dulu sudah jadi Juragan terbaik!`,
      summaryLine: `🎓 Alumni ${alumni.name} kirim kabar sukses & oleh-oleh ${formatRp(tip)} via WA!`,
    };
  }
  if (roll < 0.62) {
    const seedCropId = ALUMNI_SEED_POOL[Math.floor(rng() * ALUMNI_SEED_POOL.length) % ALUMNI_SEED_POOL.length];
    const seedQty = 3;
    if (!state.leftLotGarden) {
      state.leftLotGarden = { plots: [], totalHarvested: 0, seedStock: {} };
    }
    if (!state.leftLotGarden.seedStock) state.leftLotGarden.seedStock = {};
    state.leftLotGarden.seedStock[seedCropId] = (state.leftLotGarden.seedStock[seedCropId] ?? 0) + seedQty;
    return {
      triggered: true,
      alumniName: alumni.name,
      kind: 'rare_seeds',
      seedCropId,
      seedQty,
      waMessage: `Halo Juragan! Aku ${alumni.name} (alumni Kamar ${alumni.roomId}). Kemarin pulang kampung ketemu bibit unggul ${seedCropId}, langsung kukirim ${seedQty} bungkus buat Kebun Juragan!`,
      summaryLine: `🎓 Alumni ${alumni.name} kirim oleh-oleh ${seedQty}× bibit ${seedCropId} untuk Kebun Juragan!`,
    };
  }
  if (roll < 0.86) {
    const ratingDelta = 0.12;
    return {
      triggered: true,
      alumniName: alumni.name,
      kind: 'five_star_review',
      ratingDelta,
      waMessage: `Halo Juragan! ${alumni.name} (eks Kamar ${alumni.roomId}) baru tulis testimoni ★★★★★ buat ${state.kosName?.trim() || 'kos Juragan'} di forum anak rantau — banyak yang nanya kamar kosong tuh!`,
      summaryLine: `🎓 Alumni ${alumni.name} tulis testimoni ★★★★★ untuk kos Juragan (Rating +${ratingDelta.toFixed(2)}★)!`,
    };
  }
  // C-30: alumni datang berkunjung & bantu jaga suasana kos.
  const visitRating = (alumni.relationship ?? 65) >= 80 ? 0.10 : 0.08;
  return {
    triggered: true,
    alumniName: alumni.name,
    kind: 'kunjungan_alumni',
    ratingDelta: visitRating,
    waMessage: (alumni.relationship ?? 65) >= 80
      ? `Halo Juragan! Aku ${alumni.name}, eks Kamar ${alumni.roomId}. Kami alumni dari angkatan dulu ingin mampir reuni kecil dan berbagi pengalaman dengan penghuni baru!`
      : `Halo Juragan! Ini ${alumni.name} (eks Kamar ${alumni.roomId}). Aku lagi mampir ke sekitar kos, boleh singgah sebentar cerita-cerita sama anak kos yang baru?`,
    summaryLine: `🎓 Alumni ${alumni.name} mampir berkunjung ke kos & berbagi cerita (Rating +${visitRating.toFixed(2)}★)!`,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// #43 — Koran RT 04 Akhir Musim
// ─────────────────────────────────────────────────────────────────────────────

export interface SeasonalNewspaperIssue {
  readonly seasonIndex: number;
  readonly endedSeason: SeasonMeta;
  readonly newSeason: SeasonMeta;
  readonly editionLabel: string;
  readonly bestShippingPayout: number;
  readonly bestLaundryDayRevenue: number;
  readonly longestTenantName: string;
  readonly longestTenantDays: number;
  readonly occupiedRooms: number;
  readonly totalRooms: number;
  readonly headline: string;
  readonly hasLaundry: boolean;
}

// Utamakan perubahan nyata sejak edisi sebelumnya. Jangan mengarang perpindahan penghuni.
function newspaperHeadline(st: GameState, occupied: number, shipping: number, laundry: number): string {
  const previous = st.story?.lastNewspaperStats;
  const activeLaundry = st.sideBusiness === 'laundry';
  const candidates: string[] = [];
  if (previous && previous.occupied !== occupied) {
    candidates.push(`Kamar terisi berubah dari ${previous.occupied} menjadi ${occupied} sejak edisi lalu.`);
  }
  if (activeLaundry && laundry > (previous?.laundry ?? 0)) {
    candidates.push(`Rekor omzet harian laundry mencapai ${formatRp(laundry)}.`);
  }
  if (shipping > (previous?.shipping ?? 0)) {
    candidates.push(`Setoran terbaik lewat Kotak Kirim mencapai ${formatRp(shipping)}.`);
  }
  if (previous && st.tenantsServed > previous.served) {
    candidates.push(`Sejak edisi lalu, kos melayani ${st.tenantsServed - previous.served} penghuni lagi.`);
  }
  if (!candidates.length) {
    const rival = getRivalStats(st);
    if (rival.kosMelatiActive && !rivalrySettled(st) &&
        (rival.playerScore !== previous?.playerScore || rival.rivalScore !== previous?.rivalScore)) {
      return `Skor kosmu ${rival.playerScore} · Kos Melati ${rival.rivalScore}.`;
    }
    candidates.push(`Hari ke-${st.day} · ${occupied} dari ${st.rooms.length} kamar terisi.`,
      `Hari ke-${st.day} · Rating kos ${st.rating.toFixed(1)}★.`,
      `Sampai hari ke-${st.day}, kos sudah melayani ${st.tenantsServed} penghuni.`);
  }
  const start = Math.floor(st.day / DAYS_PER_SEASON) % candidates.length;
  for (let i = 0; i < candidates.length; i++) {
    const line = candidates[(start + i) % candidates.length];
    if (line !== previous?.headline) return line;
  }
  return `Hari ke-${st.day} · Rating kos ${st.rating.toFixed(1)}★.`;
}

/** Terbit satu kali pada awal musim baru. */
export function buildSeasonalNewspaperIfDue(state: GameState): SeasonalNewspaperIssue | null {
  if (state.day <= DAYS_PER_SEASON) return null;
  if ((state.day - 1) % DAYS_PER_SEASON !== 0) return null;

  const seasonIndex = Math.floor((state.day - 1) / DAYS_PER_SEASON);
  const sp = ensureStoryProgress(state);
  if ((sp.lastNewspaperSeasonIndex ?? 0) >= seasonIndex) return null;

  const endedSeason = getSeasonForDay(state.day - 1);
  const newSeason = getSeasonForDay(state.day);
  const bestShippingPayout = state.leftLotShippingBin?.bestPayoutAmount ?? 0;
  const bestLaundryDayRevenue = sp.bestLaundryDayRevenue ?? 0;

  let longestTenantName = 'Belum ada penghuni';
  let longestTenantDays = 0;
  let occupiedRooms = 0;
  for (const r of state.rooms) {
    if (!r.tenant) continue;
    occupiedRooms += 1;
    if (r.tenant.daysStayed > longestTenantDays) {
      longestTenantDays = r.tenant.daysStayed;
      longestTenantName = `${r.tenant.name} (Kamar ${r.id})`;
    }
  }

  return {
    seasonIndex,
    endedSeason,
    newSeason,
    editionLabel: `Edisi #${seasonIndex} · Penutup ${endedSeason.label}`,
    bestShippingPayout,
    bestLaundryDayRevenue,
    longestTenantName,
    longestTenantDays,
    occupiedRooms,
    totalRooms: state.rooms.length,
    hasLaundry: state.sideBusiness === 'laundry',
    headline: newspaperHeadline(state, occupiedRooms, bestShippingPayout, bestLaundryDayRevenue),
  };
}

/** Tandai edisi Koran RT 04 sudah diterbitkan agar tidak muncul berulang di hari yang sama. */
export function markSeasonalNewspaperSeen(state: GameState, seasonIndex: number, issue = buildSeasonalNewspaperIfDue(state)): void {
  const sp = ensureStoryProgress(state);
  if (seasonIndex <= (sp.lastNewspaperSeasonIndex ?? 0)) return;
  if (!issue || issue.seasonIndex !== seasonIndex) return;
  const { playerScore, rivalScore } = getRivalStats(state);
  sp.lastNewspaperStats = {
    playerScore, rivalScore,
    occupied: issue.occupiedRooms, served: state.tenantsServed,
    shipping: issue.bestShippingPayout, laundry: issue.bestLaundryDayRevenue, headline: issue.headline,
  };
  sp.lastNewspaperSeasonIndex = seasonIndex;
}

/** Render potongan HTML ringkas 1 halaman Koran RT 04 Akhir Musim (muat di modal 844×390). */
export function renderSeasonalNewspaperHtml(issue: SeasonalNewspaperIssue): string {
  return `
    <div data-seasonal-newspaper="1" style="background:#fefce8;border:2px solid #ca8a04;border-radius:12px;padding:10px 12px;margin-top:8px;color:#1c1917;font-size:12px;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1.5px dashed #a16207;padding-bottom:4px;margin-bottom:6px;">
        <strong style="font-size:13px;color:#854d0e;">📰 KORAN RT 04 — AKHIR MUSIM</strong>
        <span style="font-size:10.5px;font-weight:700;color:#a16207;">${issue.editionLabel}</span>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:11.5px;">
        <div style="background:#fff;border:1px solid #fde68a;border-radius:8px;padding:5px 7px;">
          <div style="color:#78716c;font-size:10px;">📦 Rekor Setoran Bang Ucok</div>
          <strong>${formatRp(issue.bestShippingPayout)}</strong>
        </div>
        <div style="background:#fff;border:1px solid #fde68a;border-radius:8px;padding:5px 7px;">
          ${issue.hasLaundry
            ? `<div style="color:#78716c;font-size:10px;">🧺 Puncak Omzet Laundry/Hari</div><strong>${formatRp(issue.bestLaundryDayRevenue)}</strong>`
            : `<div style="color:#78716c;font-size:10px;">🚪 Kamar tersedia</div><strong>${issue.totalRooms - issue.occupiedRooms} kamar</strong>`}
        </div>
        <div style="background:#fff;border:1px solid #fde68a;border-radius:8px;padding:5px 7px;">
          <div style="color:#78716c;font-size:10px;">🏠 Penghuni Paling Betah</div>
          <strong>${escapeHtml(issue.longestTenantName)} (${issue.longestTenantDays} hari)</strong>
        </div>
        <div style="background:#fff;border:1px solid #fde68a;border-radius:8px;padding:5px 7px;">
          <div style="color:#78716c;font-size:10px;">🌤️ Musim Baru Dimulai</div>
          <strong>${issue.newSeason.icon} ${issue.newSeason.label} (${issue.occupiedRooms}/${issue.totalRooms} kamar)</strong>
        </div>
      </div>
      <div style="margin-top:6px;padding:5px 8px;background:#fef3c7;border-radius:8px;font-size:11px;color:#78350f;">
        <strong>🗞️ Kabar RT 04</strong> · ${escapeHtml(issue.headline)}
      </div>
    </div>
  `;
}
