// Ringkasan "Target Berikutnya" saat pemain kembali bermain (P4-52):
// menyusun 1–4 target paling relevan dari bab cerita aktif, tagihan/menunggak,
// tugas harian, tantangan mingguan, target akhir, & calon penghuni di gerbang.
// Modul murni tanpa DOM/Three.js; HTML-nya dirender terpisah di UI.

import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { getActiveChapter } from '../../story/story.ts';
import { isMissionDone } from './missionProgress.ts';
import { computeDailyTaskSummary, isDailyTaskId } from './dailyTaskList.ts';
import { taskStep } from './questAgenda.ts';
import { formatWeeklyChallengeTitle, getCurrentWeeklyChallenge } from './weeklyChallengeRules.ts';
import { computeRemainingCycleDue } from '../economy/rentContracts.ts';
import { getEndgamePlan } from './endgameGoals.ts';

export const MAX_RETURN_TARGETS = 4;

export interface ReturnTarget {
  readonly id: string;
  readonly icon: string;
  readonly title: string;
  readonly detail: string;
  readonly menuHint: string;
}

export interface ReturnSummary {
  readonly items: readonly ReturnTarget[];
  readonly headline: string;
  /** Kunci isi — berubah saat daftar target berubah. */
  readonly key: string;
}

/**
 * P4-52: susun ringkasan target berikutnya ketika pemain kembali bermain.
 * Mengembalikan maksimal 4 target teratas (tanpa mengubah progres pemain).
 */
export function buildReturnSummary(state: GameState): ReturnSummary {
  const items: ReturnTarget[] = [];
  const add = (target: ReturnTarget): void => {
    items.push(target);
  };

  // 1) Bab cerita aktif: klaim bila semua misi selesai, atau lanjutkan misi berikutnya.
  const chapter = getActiveChapter(state);
  if (chapter) {
    const allDone = chapter.missions.every((m) => isMissionDone(state, m));
    if (allDone) {
      add({
        id: `chapter_claim_${chapter.id}`,
        icon: '🏆',
        title: `Klaim Bab ${chapter.id}: ${chapter.title}`,
        detail: `Semua misi selesai · hadiah ${formatRp(chapter.rewardMoney)} + ${chapter.rewardRating}★`,
        menuHint: 'HP → Tugas → Cerita utama',
      });
    } else {
      const nextMission = chapter.missions.find((m) => !isMissionDone(state, m));
      if (nextMission) {
        add({
          id: `chapter_${chapter.id}_${nextMission.id}`,
          icon: '📖',
          title: `Bab ${chapter.id}: ${chapter.title}`,
          detail: `${nextMission.label} · ${nextMission.progressText(state)}`,
          menuHint: 'HP → Tugas → Cerita utama',
        });
      }
    }
  }

  // 2) Tagihan: penghuni menunggak lebih mendesak, lalu tagihan yang jatuh tempo H-1.
  const lateRooms = state.rooms.filter(
    (r) => r.tenant && (r.tenant.rentStatus === 'late' || r.tenant.missedPayments > 0)
  );
  if (lateRooms.length > 0) {
    const remaining = (r: typeof lateRooms[number]) =>
      computeRemainingCycleDue(r.tenant?.agreedRent ?? 0, r.tenant?.partialRentPaid);
    lateRooms.sort((a, b) => (b.tenant?.missedPayments ?? 0) - (a.tenant?.missedPayments ?? 0) || remaining(b) - remaining(a) || a.id - b.id);
    const first = lateRooms[0];
    const totalDue = lateRooms.reduce((sum, r) => sum + remaining(r), 0);
    add({
      id: `arrears_${first.id}_${lateRooms.length}`,
      icon: '💸',
      title: `Tagih sewa ${lateRooms.length} kamar menunggak`,
      detail: `Mis. ${first.tenant?.name ?? 'Penghuni'} (Kamar ${first.id}) · sisa tagihan ${formatRp(totalDue)}`,
      menuHint: 'HP → Tagihan / WA',
    });
  } else {
    const dueSoon = state.rooms.filter(
      (r) =>
        r.tenant &&
        typeof r.tenant.nextBillDay === 'number' &&
        r.tenant.nextBillDay >= state.day &&
        r.tenant.nextBillDay - state.day <= 1
    ).sort((a, b) => (a.tenant?.nextBillDay ?? Infinity) - (b.tenant?.nextBillDay ?? Infinity) || a.id - b.id)[0];
    const dueBillDay = dueSoon?.tenant?.nextBillDay;
    if (dueSoon?.tenant && typeof dueBillDay === 'number') {
      const daysLeft = Math.max(0, dueBillDay - state.day);
      add({
        id: `due_${dueSoon.id}_${dueBillDay}`,
        icon: '⏳',
        title: `Tagihan Kamar ${dueSoon.id} jatuh tempo${daysLeft === 0 ? ' hari ini' : ' besok'}`,
        detail: `${dueSoon.tenant.name} · ${formatRp(dueSoon.tenant.rentStatus === 'due' ? computeRemainingCycleDue(dueSoon.tenant.agreedRent, dueSoon.tenant.partialRentPaid) : dueSoon.tenant.agreedRent)}`,
        menuHint: 'HP → Tagihan',
      });
    }
  }

  // 3) Tugas harian yang belum selesai (paling relevan untuk langkah pertama sesi).
  const daily = computeDailyTaskSummary(state);
  const candidates = daily.tasks.filter(t => !t.done).map(task => ({
    task, step: isDailyTaskId(task.id) ? taskStep(state, task.id) : null,
  }));
  const next = candidates.find(({ step }) => step?.status === 'Tersedia' || step?.status === 'Dikerjakan') ??
    candidates.find(({ step }) => !step) ?? candidates.find(({ step }) => step?.status === 'Menunggu');
  if (next) {
    const pendingDaily = next.task;
    add({
      id: `daily_${state.day}_${pendingDaily.id}`,
      icon: pendingDaily.icon || '✅',
      title: `Tugas harian: ${pendingDaily.title}`,
      detail: `${daily.doneCount}/${daily.total} selesai · ${next.step?.hint ?? pendingDaily.hint}`,
      menuHint: 'HP → Tugas',
    });
  }

  // 4) Tantangan mingguan aktif (klaim dulu bila sudah tuntas).
  const wc = getCurrentWeeklyChallenge(state);
  if (wc && !wc.claimed) {
    if (wc.progress >= wc.target) {
      add({
        id: `weekly_claim_${wc.week}`,
        icon: '🎁',
        title: 'Klaim hadiah tantangan mingguan',
        detail: `Minggu #${wc.week} · ${formatWeeklyChallengeTitle(wc)} · ${wc.rewardLabel}`,
        menuHint: 'HP → Tugas → Tantangan mingguan',
      });
    } else {
      add({
        id: `weekly_${wc.week}`,
        icon: '🎯',
        title: `Tantangan mingguan #${wc.week}`,
        detail: `${formatWeeklyChallengeTitle(wc)} · ${wc.progress}/${wc.target}`,
        menuHint: 'HP → Tugas → Tantangan mingguan',
      });
    }
  }

  // 5) Setelah semua bab tamat: target akhir berikutnya; atau calon penghuni di gerbang.
  if (!chapter) {
    const plan = getEndgamePlan(state);
    if (plan.next) {
      add({
        id: `endgame_${plan.next.def.id}`,
        icon: plan.next.def.icon || '🏆',
        title: plan.next.def.title,
        detail: `${plan.next.progress}/${plan.next.def.target} ${plan.next.def.unit} · klaim di HP → Tugas`,
        menuHint: 'HP → Tugas → Target Akhir',
      });
    }
  }
  if (state.prospectiveTenant) {
    add({
      id: `prospect_${state.prospectiveTenant.name}`,
      icon: '🚪',
      title: 'Calon penghuni menunggu di gerbang',
      detail: `${state.prospectiveTenant.name} · sambut & wawancara sebelum pulang`,
      menuHint: 'Dekati gerbang depan',
    });
  }

  // Urgent operations before routine progress; still retain story and daily targets.
  const priority = (id: string) => id.startsWith('arrears_') || id.startsWith('due_') ? 0 :
    id.startsWith('prospect_') ? 1 : id.startsWith('chapter_') ? 2 :
    id.startsWith('weekly_claim_') ? 3 : id.startsWith('daily_') ? 4 : 5;
  items.sort((a, b) => priority(a.id) - priority(b.id));
  items.splice(MAX_RETURN_TARGETS);
  return {
    items,
    headline:
      items.length > 0 ? '🎯 Target Berikutnya' : '🎯 Semua target utama sudah beres!',
    key: `return:${state.day}:${items.map((i) => i.id).join('|')}`,
  };
}
