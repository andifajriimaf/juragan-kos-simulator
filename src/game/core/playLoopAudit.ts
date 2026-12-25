// Audit pengalaman bermain harian (B-13, B-15, B-16):
// - B-13: evaluasi aktivitas harian yang terlalu repetitif (fokus, varian, tugas
//   tambahan, otomasi) + saran fokus harian agar variasi terjaga.
// - B-15: konsekuensi jangka panjang dari keputusan pemain (log keputusan, loyalitas,
//   tunggakan, keluhan, reputasi).
// - B-16: aktivitas produktif yang bisa dikerjakan sambil menunggu pembayaran sewa.
// Murni tanpa DOM/Three.js; semua angka dibaca dari state & modul produksi.

import type { DailyTaskFocusId, GameState } from '../../types.ts';
import { buildRecentTaskHistory, computeDailyTaskSummary, type DailyTaskId } from './dailyTaskList.ts';
import {
  buildDailyExtraTasks,
  getDailyTaskChallenge,
  getDailyTaskFocus,
  getDailyTaskFocusOption,
  getDailyTaskVariant,
} from './dailyTaskVariety.ts';
import {
  computeTenantLoyalty,
  describeLoyalty,
  getTenantDecisionLog,
} from '../tenant/tenantLoyalty.ts';

// ── B-13: aktivitas harian terlalu repetitif? ────────────────────────────────

const CORE_DAILY_IDS: readonly DailyTaskId[] = ['sweep', 'water', 'coffee', 'package'];

export interface DailyRepetitionAudit {
  readonly daysTracked: number;
  readonly fullDays: number;
  readonly variantCount: number;
  readonly focusId: DailyTaskFocusId;
  readonly extraTaskCount: number;
  readonly automationOwned: number;
  readonly hasDailyChallenge: boolean;
  readonly suggestedFocus: DailyTaskFocusId;
  readonly verdict: 'bervariasi' | 'cukup' | 'monoton';
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

function automationHelpCount(state: GameState): number {
  let count = 0;
  if (state.staffAutomation?.ujangAutoMaintain) count += 1;
  if (state.staffAutomation?.riniAutoLaundry) count += 1;
  if (state.toolUpgrades?.autoSprinkler) count += 1;
  return count;
}

/** B-13: evaluasi rutinitas harian — apakah pemain mengulang 4 tugas inti terus-menerus? */
export function evaluateDailyRepetition(state: GameState): DailyRepetitionAudit {
  const day = Number.isFinite(state.day) ? Math.max(1, Math.floor(state.day)) : 1;
  const history = buildRecentTaskHistory(state);
  let daysTracked = 0;
  let fullDays = 0;
  for (const d of history) {
    if (!d.hasData) continue;
    daysTracked += 1;
    if (d.total > 0 && d.done >= d.total) fullDays += 1;
  }

  const variants = new Set<string>();
  for (let offset = 6; offset >= 0; offset--) {
    const d = Math.max(1, day - offset);
    for (const id of CORE_DAILY_IDS) variants.add(getDailyTaskVariant(id, d).id);
  }

  const focusId = getDailyTaskFocus(state);
  const focusOpt = getDailyTaskFocusOption(focusId);
  const extraTaskCount = buildDailyExtraTasks(state).length;
  const automationOwned = automationHelpCount(state);
  const hasDailyChallenge = getDailyTaskChallenge(state) !== null;

  const sweepBonus = getDailyTaskVariant('sweep', day).bonusPct > 0 || getDailyTaskVariant('water', day).bonusPct > 0;
  const socialBonus = getDailyTaskVariant('coffee', day).bonusPct > 0 || getDailyTaskVariant('package', day).bonusPct > 0;
  let suggestedFocus: DailyTaskFocusId = sweepBonus ? 'bersih' : socialBonus ? 'sosial' : 'seimbang';

  let verdict: DailyRepetitionAudit['verdict'];
  if (
    fullDays >= 3 &&
    focusId === 'seimbang' &&
    extraTaskCount === 0 &&
    automationOwned === 0 &&
    !hasDailyChallenge
  ) {
    verdict = 'monoton';
    // Saat dua fokus sama-sama memungkinkan, rotasi saran tanpa menimpa pilihan pemain.
    if (!state.rooms.some(room => room.tenant) && !state.ojolOrder?.active) suggestedFocus = 'bersih';
    else if (sweepBonus === socialBonus) suggestedFocus = day % 2 ? 'bersih' : 'sosial';
  } else if (
    fullDays >= 1 &&
    (focusId !== 'seimbang' || extraTaskCount > 0 || automationOwned > 0 || hasDailyChallenge)
  ) {
    verdict = 'bervariasi';
  } else {
    verdict = 'cukup';
  }

  const summary = `7 hari: ${fullDays}/${daysTracked} hari tuntas · fokus ${focusOpt.icon} ${focusOpt.label} · ${extraTaskCount} tugas tambahan · ${automationOwned} otomasi · ${variants.size} varian unik.`;

  let advice: string;
  if (verdict === 'monoton') {
    advice = `Aktivitas terasa berulang (${fullDays} hari penuh berturut-turut) — ganti fokus ke ${getDailyTaskFocusOption(suggestedFocus).label}, buka tugas tambahan (Laundry/kebun/peliharaan), atau aktifkan otomasi Kang Ujang/Penyiram Otomatis.`;
  } else if (verdict === 'cukup') {
    advice = `Coba variasikan rutinitas: pilih fokus ${getDailyTaskFocusOption(suggestedFocus).label} hari ini, kerjakan tugas tambahan, atau pakai otomasi agar 4 tugas inti tidak terasa sama tiap hari.`;
  } else {
    advice = `Variasi harian sudah bagus — fokus ${focusOpt.label}, ${extraTaskCount} tugas tambahan, & ${automationOwned} otomasi membantu mengurangi pengulangan.`;
  }

  return {
    daysTracked,
    fullDays,
    variantCount: variants.size,
    focusId,
    extraTaskCount,
    automationOwned,
    hasDailyChallenge,
    suggestedFocus,
    verdict,
    summary,
    advice,
    key: `repeat:${day}:${fullDays}:${daysTracked}:${focusId}:${extraTaskCount}:${automationOwned}:${hasDailyChallenge ? 1 : 0}`,
  };
}

// ── B-15: konsekuensi keputusan pemain dalam jangka panjang ──────────────────

export type ConsequenceStatus = 'aman' | 'waspada' | 'risiko';

export interface LongTermConsequenceRow {
  readonly id: 'keputusan' | 'loyalitas' | 'nunggak' | 'keluhan' | 'reputasi';
  readonly icon: string;
  readonly label: string;
  readonly status: ConsequenceStatus;
  readonly detail: string;
}

export interface LongTermConsequencesAudit {
  readonly rows: readonly LongTermConsequenceRow[];
  readonly decisionsLogged: number;
  readonly positiveDecisions: number;
  readonly negativeDecisions: number;
  readonly atRiskTenants: number;
  readonly verdict: ConsequenceStatus;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/** B-15: proyeksi efek jangka panjang dari keputusan pemain terhadap penghuni & kos. */
export function evaluateLongTermConsequences(state: GameState): LongTermConsequencesAudit {
  const log = getTenantDecisionLog(state);
  let positiveDecisions = 0;
  let negativeDecisions = 0;
  for (const entry of log) {
    if (entry.loyaltyDelta > 0) positiveDecisions += 1;
    else if (entry.loyaltyDelta < 0) negativeDecisions += 1;
  }

  let tenantCount = 0;
  let loyaltySum = 0;
  let atRiskTenants = 0;
  let lateCount = 0;
  let missedTotal = 0;
  let lowLoyaltyCount = 0;
  let unresolvedComplaints = 0;
  for (const room of state.rooms ?? []) {
    const t = room.tenant;
    if (!t) continue;
    tenantCount += 1;
    const loyalty = computeTenantLoyalty(state, room.id, t);
    loyaltySum += loyalty;
    if (loyalty < 40) lowLoyaltyCount += 1;
    if (t.rentStatus === 'late' || (t.missedPayments ?? 0) > 0) lateCount += 1;
    missedTotal += Math.max(0, Math.floor(t.missedPayments ?? 0));
    if (t.complaint && !t.complaint.resolved) unresolvedComplaints += 1;
    if (
      loyalty < 40 ||
      t.rentStatus === 'late' ||
      t.moveOutOnCycleEnd === true
    ) {
      atRiskTenants += 1;
    }
  }
  const avgLoyalty = tenantCount > 0 ? Math.round(loyaltySum / tenantCount) : 0;
  const loyaltyInfo = describeLoyalty(avgLoyalty);
  const reputation = Math.round(state.reputation ?? 60);

  const decisionStatus: ConsequenceStatus =
    negativeDecisions > positiveDecisions && negativeDecisions >= 2
      ? 'waspada'
      : negativeDecisions >= 4 && positiveDecisions === 0
        ? 'risiko'
        : 'aman';
  const loyaltyStatus: ConsequenceStatus =
    atRiskTenants >= 2 || lowLoyaltyCount >= 2
      ? 'risiko'
      : atRiskTenants === 1 || lowLoyaltyCount === 1
        ? 'waspada'
        : 'aman';
  const arrearsStatus: ConsequenceStatus =
    lateCount >= 2 || missedTotal >= 15 ? 'risiko' : lateCount === 1 ? 'waspada' : 'aman';
  const complaintStatus: ConsequenceStatus =
    unresolvedComplaints >= 2 ? 'risiko' : unresolvedComplaints === 1 ? 'waspada' : 'aman';
  const repStatus: ConsequenceStatus = reputation < 45 ? 'waspada' : 'aman';

  const rows: LongTermConsequenceRow[] = [
    {
      id: 'keputusan',
      icon: '📝',
      label: 'Catatan keputusan Juragan',
      status: decisionStatus,
      detail:
        log.length === 0
          ? 'Belum ada keputusan tercatat — setiap pilihan (kasih tempo, tagih penuh, turunkan tarif, usir) akan tersimpan & memengaruhi loyalitas.'
          : `${log.length} keputusan tercatat (${positiveDecisions} menaikkan, ${negativeDecisions} menurunkan loyalitas) — efeknya terasa beberapa siklus ke depan.`,
    },
    {
      id: 'loyalitas',
      icon: '💚',
      label: 'Loyalitas penghuni',
      status: loyaltyStatus,
      detail:
        tenantCount === 0
          ? 'Belum ada penghuni — loyalitas dihitung setelah kamar terisi.'
          : `Rata-rata loyalitas ${avgLoyalty}/100 (${loyaltyInfo.label}) · ${atRiskTenants} penghuni berisiko pindah.`,
    },
    {
      id: 'nunggak',
      icon: '💸',
      label: 'Tunggakan sewa',
      status: arrearsStatus,
      detail:
        lateCount === 0
          ? 'Tidak ada penghuni menunggak — tagihan lancar.'
          : `${lateCount} penghuni menunggak (total ${missedTotal} hari) — deposit & loyalitas ikut tergerus.`,
    },
    {
      id: 'keluhan',
      icon: '🛠️',
      label: 'Keluhan terbuka',
      status: complaintStatus,
      detail:
        unresolvedComplaints === 0
          ? 'Tidak ada keluhan yang menggantung.'
          : `${unresolvedComplaints} keluhan belum selesai — kepuasan & rating bisa turun tiap hari.`,
    },
    {
      id: 'reputasi',
      icon: '🏅',
      label: 'Reputasi Juragan',
      status: repStatus,
      detail: `Reputasi ${reputation}/100 — memengaruhi kalimat warga & peluang calon penghuni datang.`,
    },
  ];

  let verdict: ConsequenceStatus = 'aman';
  for (const row of rows) {
    if (row.status === 'risiko') {
      verdict = 'risiko';
      break;
    }
    if (row.status === 'waspada') verdict = 'waspada';
  }

  const summary = `Konsekuensi jangka panjang: ${log.length} keputusan (${positiveDecisions}+/${negativeDecisions}−) · ${atRiskTenants} penghuni berisiko pindah · ${lateCount} menunggak · ${unresolvedComplaints} keluhan · reputasi ${reputation}/100 → ${verdict}.`;
  const advice =
    verdict === 'risiko'
      ? 'Ada konsekuensi yang menumpuk: selesaikan keluhan, tagih tunggakan dengan tempo yang jelas, & beri apresiasi (kopi/turun tarif) supaya penghuni tidak pindah massal.'
      : verdict === 'waspada'
        ? 'Perhatikan sinyal jangka panjang: kurangi keputusan yang menurunkan loyalitas, segera bereskan keluhan, & jaga tunggakan tetap 0.'
        : 'Keputusan & loyalitas jangka panjang aman — keputusan baik (tempo, turun tarif, selesaikan keluhan) akan terbawa ke siklus berikutnya.';

  return {
    rows,
    decisionsLogged: log.length,
    positiveDecisions,
    negativeDecisions,
    atRiskTenants,
    verdict,
    summary,
    advice,
    key: `longterm:${state.day}:${log.length}:${positiveDecisions}:${negativeDecisions}:${atRiskTenants}:${lateCount}:${unresolvedComplaints}:${reputation}`,
  };
}

// ── B-16: aktivitas saat menunggu pembayaran sewa ────────────────────────────

export interface WaitingTenantInfo {
  readonly name: string;
  readonly roomId: number;
  readonly status: 'Menunggak' | 'Janji bayar' | 'Jatuh tempo';
  readonly daysLeft: number | null;
}

export interface WaitingActivityRow {
  readonly id: string;
  readonly icon: string;
  readonly label: string;
  readonly available: boolean;
  readonly note: string;
}

export interface RentWaitingActivitiesAudit {
  readonly waitingTenants: readonly WaitingTenantInfo[];
  readonly waitingCount: number;
  readonly activities: readonly WaitingActivityRow[];
  readonly availableCount: number;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/** B-16: daftar aktivitas produktif saat menunggu pembayaran sewa penghuni. */
export function evaluateRentWaitingActivities(state: GameState): RentWaitingActivitiesAudit {
  const day = Number.isFinite(state.day) ? Math.max(1, Math.floor(state.day)) : 1;
  const waitingTenants: WaitingTenantInfo[] = [];
  for (const room of state.rooms ?? []) {
    const t = room.tenant;
    if (!t) continue;
    if (t.rentStatus === 'late' || (t.missedPayments ?? 0) > 0) {
      const daysLeft =
        typeof t.politePayDay === 'number' && t.politePayDay >= day
          ? t.politePayDay - day
          : null;
      waitingTenants.push({ name: t.name, roomId: room.id, status: 'Menunggak', daysLeft });
    } else if (t.rentStatus === 'due') {
      waitingTenants.push({ name: t.name, roomId: room.id, status: 'Jatuh tempo', daysLeft: 0 });
    } else if (typeof t.politePayDay === 'number' && t.politePayDay >= day) {
      waitingTenants.push({
        name: t.name,
        roomId: room.id,
        status: 'Janji bayar',
        daysLeft: t.politePayDay - day,
      });
    } else if (
      typeof t.nextBillDay === 'number' &&
      t.nextBillDay >= day &&
      t.nextBillDay - day <= 1
    ) {
      waitingTenants.push({
        name: t.name,
        roomId: room.id,
        status: 'Jatuh tempo',
        daysLeft: t.nextBillDay - day,
      });
    }
  }

  const activities: WaitingActivityRow[] = [];
  const taskSummary = computeDailyTaskSummary(state);
  for (const task of taskSummary.tasks) {
    if (task.done) continue;
    activities.push({
      id: `task:${task.id}`,
      icon: task.icon,
      label: task.title,
      available: true,
      note: task.hint,
    });
  }
  for (const extra of buildDailyExtraTasks(state)) {
    if (extra.done) continue;
    activities.push({
      id: `extra:${extra.id}`,
      icon: extra.icon,
      label: extra.title,
      available: true,
      note: extra.hint,
    });
  }

  const ojolPending = Boolean(state.ojolOrder?.active && !state.ojolOrder.placedAtDoor);
  activities.push({
    id: 'ojol',
    icon: '📦',
    label: 'Urus paket Ojol/COD',
    available: ojolPending,
    note: ojolPending
      ? 'Ambil/antar paket di gerbang lalu kabari penghuni lewat WA.'
      : 'Tidak ada paket menunggu.',
  });

  const petPending =
    (Boolean(state.hasPetCat) && state.petCatPettedDay !== day) ||
    (Boolean(state.hasPetDog) && state.petDogPettedDay !== day);
  activities.push({
    id: 'pet',
    icon: '🐾',
    label: 'Main dengan peliharaan',
    available: petPending,
    note: petPending ? 'Elus & ajak main kucing/anjing peliharaan.' : 'Belum ada peliharaan yang menunggu.',
  });

  const laundryOpen = state.sideBusiness === 'laundry';
  activities.push({
    id: 'laundry',
    icon: '🧺',
    label: 'Cek antrean Laundry',
    available: laundryOpen,
    note: laundryOpen ? 'Layani pelanggan & mesin cuci yang sudah selesai.' : 'Buka usaha Laundry di Blok B dulu.',
  });

  const gardenReady = Boolean(state.leftLotGarden);
  activities.push({
    id: 'garden',
    icon: '🌱',
    label: 'Urus Kebun Lahan Kiri',
    available: gardenReady,
    note: gardenReady ? 'Siram, pupuk, atau panen sayur sambil menunggu.' : 'Kebun Lahan Kiri belum dibuka.',
  });

  const fishingReady = Boolean(state.leftLotFishing);
  activities.push({
    id: 'fishing',
    icon: '🎣',
    label: 'Mancing di Danau Lahan Kiri',
    available: fishingReady,
    note: fishingReady ? 'Lempar pancing selama menunggu pembayaran.' : 'Danau Lahan Kiri belum terbuka.',
  });

  activities.push({
    id: 'wa',
    icon: '💬',
    label: 'Ingatkan lewat WhatsApp',
    available: waitingTenants.length > 0,
    note:
      waitingTenants.length > 0
        ? 'Kirim pengingat ramah ke penghuni yang menunggak/janji bayar.'
        : 'Belum ada yang perlu diingatkan.',
  });

  let availableCount = 0;
  let firstAvailable: WaitingActivityRow | null = null;
  for (const row of activities) {
    if (!row.available) continue;
    availableCount += 1;
    if (!firstAvailable) firstAvailable = row;
  }

  const first = waitingTenants[0];
  const waitingText =
    waitingTenants.length > 0 && first
      ? `Menunggu pembayaran ${waitingTenants.length} penghuni (${first.name} · K.${first.roomId} · ${first.status}${first.daysLeft !== null ? ` ${first.daysLeft} hari lagi` : ''})`
      : 'Belum ada pembayaran sewa yang ditunggu';

  const summary = `${waitingText} · ${availableCount} aktivitas tersedia${firstAvailable ? ` (mis. ${firstAvailable.icon} ${firstAvailable.label})` : ''}.`;

  let advice: string;
  if (waitingTenants.length > 0) {
    advice = firstAvailable
      ? `Sambil menunggu, kerjakan ${firstAvailable.label} atau kirim pengingat WA sebelum jatuh tempo — tetap produktif tanpa biaya tambahan.`
      : 'Sambil menunggu pembayaran, tidak ada aktivitas tersedia — istirahat atau ganti hari untuk tugas baru.';
  } else if (availableCount > 0) {
    advice =
      'Belum ada yang menunggak — tetap isi kamar & tagih sewa rutin; saat menunggu pembayaran, kartu ini menyarankan aktivitas produktif.';
  } else {
    advice = 'Tidak ada aktivitas tersedia saat ini — isi kamar atau tunggu hari berikutnya.';
  }

  return {
    waitingTenants,
    waitingCount: waitingTenants.length,
    activities,
    availableCount,
    summary,
    advice,
    key: `rentwait:${day}:${waitingTenants.length}:${availableCount}:${activities
      .filter((a) => a.available)
      .map((a) => a.id)
      .join(',')}`,
  };
}
