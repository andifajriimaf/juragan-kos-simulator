import { letter, pathPicker } from '../legacy.ts';
import { getMonthlyCareProgress, MONTHLY_CARE_TARGET } from '../../game/core/monthlyGoals.ts';
import { agendaIcon, agendaMenu, agendaSheet } from './agendaUi.ts';
import { getCalendarDate } from './calendarTab.ts';
import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import {
  buildRecentTaskHistory,
  computeDailyTaskSummary,
  getHistoricalTaskDetails,
  hasHistoricalTaskDetails,
  isDailyTaskId,
  type DailyTaskId,
  type DailyTaskItem,
} from '../../game/core/dailyTaskList.ts';
import {
  DAILY_TASK_FOCUS_OPTIONS,
  evaluateIdleWait,
  getDailyTaskChallenge,
  getDailyTaskFocus,
  getDailyTaskFocusOption,
} from '../../game/core/dailyTaskVariety.ts';
import { getCommunityOrderProgress } from '../../game/sideZone/communityOrderRules.ts';
import { GARDEN_CROPS } from '../../game/sideZone/gardenRules.ts';
import { getCollectionBookSummary } from '../../story/collectionBook.ts';
import { activePin, taskStep, rewardForLevel } from '../../game/core/questAgenda.ts';
import { evaluateChapterEffort } from '../../game/core/chapterDifficulty.ts';
import { findChapterBlockers } from '../../game/core/missionBlockers.ts';
import { isMissionDone } from '../../game/core/missionProgress.ts';
import { renderTodaySuggestion } from './todaySuggestion.ts';
import { getEndgamePlan } from '../../game/core/endgameGoals.ts';
import { computeLevelXpProgress, XP_RULE_SHORT } from '../../game/core/levelProgress.ts';
import { getActiveChapter, ensureStoryProgress } from '../../story/story.ts';
import { escapeHtml } from '../html.ts';
import { weeklyAlternatives, formatWeeklyChallengeTitle, getCurrentWeeklyChallenge } from '../../game/core/weeklyChallengeRules.ts';
import { renderRetentionEvalCard } from './retentionAuditCard.ts';
import {
  renderGameplayProgressionCard,
  renderPostTutorialCard,
} from './gameplayProgressionCard.ts';

function renderTaskHistory(st: GameState): string {
  const days = buildRecentTaskHistory(st);
  const cells = days
    .map((d) => {
      const value = d.hasData ? `${d.done}/${d.total}` : '–';
      const label = d.isToday ? 'Hari ini' : d.day >= 1 ? `Hari ${d.day}` : '—';
      const ariaLabel = d.isToday
        ? `Hari ini: ${value} tugas selesai`
        : d.hasData
          ? `Hari ${d.day}: ${value} tugas selesai`
          : d.day >= 1
            ? `Hari ${d.day}: belum ada data`
            : 'Belum ada data';
      const cls = `task-history-day${d.isToday ? ' today' : ''}${d.hasData ? '' : ' empty'}`;
      return `
          <div class="${cls}" role="listitem" data-task-history-day="${d.day}" aria-label="${ariaLabel}">
            <span class="task-history-count">${value}</span>
            <span class="task-history-label">${label}</span>
          </div>`;
    })
    .join('');
  return `
        <div class="task-history">
          <div class="task-history-title">Riwayat 7 Hari</div>
          <div class="task-history-strip" role="list" aria-label="Riwayat 7 hari tugas harian">${cells}
          </div>
        </div>`;
}

/** HTML layar Tugas Harian di HP Juragan. */
export function renderTasksTab(st: GameState, view = 'daily'): string {
  const summary = computeDailyTaskSummary(st);
  const pin = activePin(st);
  const chapter = getActiveChapter(st);
  const wc = getCurrentWeeklyChallenge(st);
  const choices = weeklyAlternatives(st);
  const weeklyPicker = choices.length ? `<details class="mini-fold">
    <summary>Ganti target minggu ini</summary>
    <p>Pilih sekali sebelum ada progres. Target lama diganti sampai akhir hari ke-${choices[0].week * 7}.</p>
    ${choices.map(c => `<button type="button" class="hp-card" style="min-height:44px;width:100%" data-weekly-choice="${c.kind}" data-week="${c.week}">Pilih ${escapeHtml(c.title)}<br>${escapeHtml(c.rewardLabel)}</button>`).join('')}
  </details>` : '';
  const complaints = (st.rooms ?? []).map(r => {
    const t = r.tenant;
    const c = t?.complaint;
    if (!t || !c || c.resolved) return '';
    return `<p><b>${escapeHtml(t.name)} · Kamar ${r.id}</b><br>${escapeHtml(c.message)}
      <br>Hadiah ${formatRp(c.rewardMoney)}${c.repairCost ? ' · Biaya ' + formatRp(c.repairCost) : ''}</p>`;
  }).join('');
  const history = buildRecentTaskHistory(st).filter(d=>d.hasData && !d.isToday).reverse().map(d=>{
    const snap = st.dailyReportHistory?.find(s=>s.day===d.day);
    const details = snap && getHistoricalTaskDetails(snap);
    if (!snap || !details) return `<p>Hari ${d.day} · ${d.done}/${d.total} · Detail belum tercatat (total minimum)</p>`;
    const lines = details.map(t=>escapeHtml(t.title) + (t.done ? ' ✓' : ' · Terlewat'));
    if (!hasHistoricalTaskDetails(snap)) lines.push('Detail tugas tambahan lama belum tercatat lengkap (total minimum).');
    const receipts = (snap.taskReceipts ?? []).map(tx=>escapeHtml(tx.title)+' +'+formatRp(tx.amount));
    return `<p><b>Hari ${d.day}</b><br>${[...lines,...receipts].join('<br>')}</p>`;
  }).join('');
  const focusId = getDailyTaskFocus(st);
  const focusOption = getDailyTaskFocusOption(focusId);
  const xp = computeLevelXpProgress(st);
  const idleWait = evaluateIdleWait(st);
  const challenge = getDailyTaskChallenge(st);
  const focusChips = DAILY_TASK_FOCUS_OPTIONS.map((opt) => {
    const active = opt.id === focusId;
    return `<button type="button" class="task-focus-chip${active ? ' active' : ''}" data-task-focus="${opt.id}" aria-pressed="${active ? 'true' : 'false'}">${opt.icon} ${escapeHtml(opt.label)}</button>`;
  }).join('');
  const idleCard = idleWait.active
    ? `
        <div class="task-idle-card" role="note">
          <div class="task-idle-title">${escapeHtml(idleWait.title)}</div>
          <div class="task-idle-detail">${escapeHtml(idleWait.detail)}</div>
          ${idleWait.suggestions.length
            ? `<div class="task-idle-tags">${idleWait.suggestions.map((s) => `<span class="task-idle-tag">${escapeHtml(s)}</span>`).join('')}</div>`
            : ''}
        </div>`
    : '';
  const challengeCard = challenge
    ? `
        <div class="task-challenge-card${challenge.done ? ' done' : ''}">
          <div class="task-challenge-head">
            <span class="task-challenge-title">${challenge.def.icon} ${escapeHtml(challenge.def.title)}</span>
            <span class="task-challenge-progress">${challenge.progress}/${challenge.def.target}</span>
          </div>
          <div class="task-challenge-desc">${escapeHtml(challenge.def.desc)}</div>
          <div class="task-challenge-reward">🏆 Hadiah: ${formatRp(challenge.def.rewardBaseRp)} + ${challenge.def.rewardRating}★ (ikut skala Level) · Tantangan late game</div>
          ${
            challenge.claimed
              ? '<span class="task-challenge-claimed">✓ Sudah diklaim</span>'
              : challenge.done
                ? '<button type="button" class="task-challenge-claim" data-claim-daily-challenge="1">Klaim Hadiah</button>'
                : '<span class="task-challenge-hint">Selesaikan tantangan ini untuk klaim hadiah</span>'
          }
        </div>`
    : '';
  const rows = summary.tasks
    .filter((task): task is DailyTaskItem & { id: DailyTaskId } => isDailyTaskId(task.id))
    .map((task) => {
      const pinned = pin?.id === task.id;
      const step = taskStep(st, task.id);
      const track = task.done || step.status === 'Terlewat' || step.status === 'Terkunci' ? '' :
        `<button type="button" data-pin-task="${task.id}" aria-pressed="${pinned}">${pinned?'Berhenti melacak':'Lacak'}</button>`;
      const cls = task.done ? 'task-row done' : 'task-row';
      const checkCls = task.done ? 'task-row-check done' : 'task-row-check';
      const title = escapeHtml(task.title);
      const hint = pinned ? 'Dilacak' + (step.room ? ' · ' + step.room : task.id === 'water' ? ' · Pot sudut' : '')
        : step.status === 'Tersedia' && task.id === 'sweep' ? 'Sebelum 14.00'
        : step.status === 'Menunggu' && task.id === 'water' ? 'Mulai 14.00'
        : step.status;
      const action = task.done ? 'Selesai'
        : task.id === 'package' ? 'Cek paket' : task.id === 'sweep' ? 'Cari sampah' : 'Cari pot';
      const baseReward = !task.done && (task.id === 'sweep' || task.id === 'water') && step.status !== 'Terlewat'
        ? `<p>Dasar ${formatRp(rewardForLevel(2500, chapter?.id ?? 6))}${task.id === 'sweep' ? ' + Rp 15.000 per tumpukan' : ''}</p>` : '';
      return agendaSheet(title, `
        <span class="${cls}" data-pinned="${pinned}">
          <span class="agenda-tile ${task.id}">${agendaIcon(task.id)}</span>
          <span class="agenda-copy">${title}<small>${hint}</small></span>
          <span class="${checkCls}" aria-hidden="true">${task.done ? '✓' : agendaIcon(pinned ? 'pin' : 'next')}</span>
        </span>`, `
        <p><b>${step.status}</b> · ${escapeHtml(step.hint)}</p>${baseReward}
        ${task.bonusLabel ? `<p>⭐ ${escapeHtml(task.bonusLabel)}</p>` : ''}
        <div class="hp-tools">
          <button type="button" data-task="${task.id}">${action}</button>
          ${track}
        </div>`);
    })
    .join('');
  const extraRows = summary.tasks
    .filter((task) => !isDailyTaskId(task.id))
    .map(
      (task) => `
        <div class="task-extra-row${task.done ? ' done' : ''}" data-extra-task="${task.id}">
          <span class="task-row-ico" aria-hidden="true">${task.icon}</span>
          <span class="task-row-copy">
            <span class="task-row-title">${escapeHtml(task.title)}</span>
            <span class="task-row-hint">${escapeHtml(task.hint)}</span>
          </span>
          <span class="${task.done ? 'task-row-check done' : 'task-row-check'}" aria-hidden="true">✓</span>
        </div>`
    )
    .join('');
  const extrasBlock = extraRows
    ? `
        <div class="task-extra-list">
          <div class="task-extra-title">⭐ Tugas Tambahan · Level & Fasilitas</div>${extraRows}
        </div>`
    : '';
  const date = getCalendarDate(st.day);
  const focusMenu = agendaMenu('Fokus & agenda', 'focus', `
        <div class="task-focus-card">
          <div class="task-focus-head">
            <span class="task-focus-title">🎯 Target Aktivitas Hari Ini</span>
            <span class="task-focus-current">${focusOption.icon} ${escapeHtml(focusOption.label)}</span>
          </div>
          <div class="task-focus-chips" role="group" aria-label="Pilih fokus aktivitas harian">${focusChips}</div>
          <div class="task-focus-hint">${escapeHtml(focusOption.hint)}</div>
        </div>
        ${renderTodaySuggestion(st)}
        ${idleCard}
        <button type="button" class="hp-card" data-agenda-more>Cerita &amp; pesanan</button>`);
  return `
      <div class="phone-app-header task-header" data-agenda>
        ${agendaIcon('task')}
        <div class="agenda-copy">Tugas Harian<small>${date.dayName}, ${date.date} ${date.monthName}</small></div>
        ${focusMenu}
        <div class="agenda-progress">
          <b>${summary.doneCount} dari ${summary.total} selesai</b><b>${summary.percent}%</b>
          <div class="task-progress-bar" role="progressbar" aria-label="Tugas Hari Ini" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${summary.percent}">
            <span style="width:${summary.percent}%"></span>
          </div>
        </div>
      </div>
      <div class="task-switch">
        ${[['daily','Harian'], ['story','Cerita'], ['album','Koleksi']].map(([id, title]) =>
          `<button data-task-view="${id}" aria-pressed="${view === id}">${title}</button>`).join('')}
      </div>
      <div class="phone-scroll-body agenda-body task-body">
        <div class="task-pane" ${view === 'daily' ? '' : 'hidden'}>
        <div class="agenda-list">${rows}</div>

        ${extrasBlock}
        ${challengeCard}
        ${pin ? '<button data-app="peta" class="hp-card">📌 Buka Peta Kos</button>' : ''}
        </div>
        <div class="task-pane" ${view === 'story' ? '' : 'hidden'}>
        <details class="hp-card" data-phone-section="story"><summary>Cerita utama · ${chapter ? `Bab ${chapter.id} · ${chapter.missions.filter(m => isMissionDone(st,m)).length}/${chapter.missions.length}` : 'Tuntas'}</summary>
        ${chapter ? `<h4>Bab ${chapter.id} · ${escapeHtml(chapter.title)}</h4>
          <p>${escapeHtml(chapter.objectiveLabel)}</p>
          ${chapter.missions.map(m=>`<p>${isMissionDone(st,m)?'✓':'○'} ${escapeHtml(m.label)} · ${escapeHtml(m.progressText(st))}</p>`).join('')}
          Hadiah bab · ${formatRp(chapter.rewardMoney)} · +${chapter.rewardRating}★
          ${(() => {
            const effort = evaluateChapterEffort(chapter);
            const blockers = findChapterBlockers(st, chapter).slice(0, 2);
            const blockerHtml = blockers.length
              ? blockers.map(b => `<p style="color:${b.severity === 'blocked' ? '#b91c1c' : '#92400e'};">${b.severity === 'blocked' ? '⛔' : '⏳'} ${escapeHtml(b.reason)} <br><span style="color:#475569;">${escapeHtml(b.fix)}</span></p>`).join('')
              : '';
            return `<p title="${escapeHtml(effort.notes.join(' · '))}">Kesulitan bab · ${effort.icon} ${escapeHtml(effort.label)}${effort.costRp > 0 ? ` · biaya wajib ±${formatRp(effort.costRp)}` : ''}</p>${blockerHtml}`;
          })()}
          <p style="color:#475569;">ℹ️ ${escapeHtml(XP_RULE_SHORT)} — saat ini XP ${xp.xp}/${xp.xpMax}. Progres yang pernah tercapai tetap dihitung ✓.</p>`
        : `Semua bab tuntas. Buka Koleksi untuk membaca surat dan memilih fokus Legenda. <button class="btn-secondary" data-task-view="album">Buka Koleksi</button>`}</details>
        <details class="hp-card" data-phone-section="complaints"><summary>Keluhan penghuni</summary>
          ${complaints || 'Tidak ada keluhan aktif.'}<button class="hp-card" data-app="wa">Buka WhatsApp</button></details>
        <details class="hp-card" data-phone-section="weekly"><summary>Tantangan mingguan${wc ? ` · ${wc.progress}/${wc.target}${wc.claimed ? ' · Diklaim' : wc.progress >= wc.target ? ' · Klaim hadiah' : ''}` : ''}</summary>
          ${wc ? `<p>${escapeHtml(formatWeeklyChallengeTitle(wc))} · ${wc.progress}/${wc.target}</p>Hadiah · ${escapeHtml(wc.rewardLabel)}
            ${wc.claimed ? ' · Sudah diklaim' : wc.progress>=wc.target ? '<button id="phone-claim-weekly" class="hp-card">Klaim hadiah</button>' : ' · Selesaikan target dulu'}<br><small>Sampai akhir hari ke-${wc.week * 7}</small>` : 'Belum ada tantangan aktif.'}${weeklyPicker}</details>
        ${renderCommunityOrderCard(st)}
        </div>
        <div class="task-pane" ${view === 'album' ? '' : 'hidden'}>
        <details class="hp-card" data-phone-section="history"><summary>Riwayat harian</summary>${renderTaskHistory(st)}${history || "Selesaikan satu hari untuk melihat riwayat."}</details>
        <details class="hp-card task-section" data-phone-section="album"><summary>📖 Album & koleksi</summary>${renderCollectionAlbumCard(st)}</details>
        ${renderEndgameCard(st)}
        <details class="hp-card task-section" data-phone-section="guidance"><summary>Panduan progres & evaluasi</summary>
        ${renderPostTutorialCard(st)}
        <div class="bill-card"><b>Target Bulanan: Kos Nyaman</b><div>${getMonthlyCareProgress(st).qualifyingDays}/${MONTHLY_CARE_TARGET} hari · ${getMonthlyCareProgress(st).badges} lencana terkumpul</div><small>Rating 3★ atau lebih, minimal satu penghuni, semua puas ≥70. Siklus tagihan 10 hari; tidak harus berturut-turut dan tanpa penalti jika terlewat.</small></div>
        ${renderRetentionEvalCard(st)}
        ${renderGameplayProgressionCard(st)}</details></div>
      </div>
    `;
}

/** Kartu Pesanan Komunitas Mingguan RT 04 (target 3 hari sayur/ikan dari Tas). */
export function renderCommunityOrderCard(st: GameState): string {
  const prog = getCommunityOrderProgress(st);
  const { order } = prog;
  const seedName = GARDEN_CROPS[order.rewardSeedCropId]?.name ?? order.rewardSeedCropId;
  const reqRows = prog.items
    .map(
      (it) => `
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;padding:2px 0;color:${it.met ? '#15803d' : '#334155'};">
        <span>${it.met ? '✅' : '▫️'} ${escapeHtml(it.req.label)}</span>
        <b>${it.have}/${it.req.qty} di Tas</b>
      </div>`
    )
    .join('');

  const actionHtml = order.completed
    ? `<div style="margin-top:5px;font-size:11px;font-weight:700;color:#15803d;">✅ Pesanan selesai! Pesanan RT 04 baru muncul siklus berikutnya.</div>`
    : `<button id="phone-fulfill-community-order" type="button" class="btn-primary" ${prog.canFulfill ? '' : 'disabled'} style="width:100%;margin-top:6px;padding:6px 10px;font-size:11.5px;${prog.canFulfill ? '' : 'opacity:0.55;cursor:not-allowed;'}">
        ${prog.canFulfill ? '📦 Serahkan dari Tas & Klaim Hadiah' : '🎒 Kumpulkan Bahan di Tas Dulu'}
      </button>`;

  return `
    <details class="hp-card" data-phone-section="order">
      <summary data-community-order tabindex="0">Pesanan Komunitas RT 04 · ${order.completed ? 'Selesai' : prog.canFulfill ? 'Siap diserahkan' : `Sisa ${prog.daysLeft} hari`}</summary>
      <div style="font-size:11.5px;font-weight:800;color:#78350f;">${escapeHtml(order.title)}</div>
      <div style="font-size:10.5px;color:#57534e;margin:2px 0 5px;">${escapeHtml(order.description)}</div>
      ${reqRows}
      <div style="font-size:10.5px;color:#92400e;margin-top:4px;">
        🎁 Hadiah: <b>${formatRp(order.rewardMoney)}</b> · Reputasi <b>+${order.rewardReputation}</b> · <b>${order.rewardSeedQty}× Bibit ${escapeHtml(seedName)}</b>
      </div>
      ${actionHtml}
    </details>`;
}

/** Kartu ringkas Buku Koleksi / Album RT 04 (Ikan, Panen Kebun, & Kenangan Heart Events). */
export function renderCollectionAlbumCard(st: GameState): string {
  const col = getCollectionBookSummary(st);
  const fishChips = col.fish
    .map(
      (f) =>
        `<span style="display:inline-flex;align-items:center;gap:3px;padding:3px 7px;border-radius:999px;font-size:10.5px;font-weight:700;background:${f.discovered ? '#ecfdf5' : '#f1f5f9'};color:${f.discovered ? '#047857' : '#94a3b8'};border:1px solid ${f.discovered ? '#a7f3d0' : '#e2e8f0'};">${f.discovered ? f.emoji : '❓'} ${f.discovered ? f.name : '???'}${f.discovered && typeof f.bestWeightKg === 'number' ? ` · 🏆 ${f.bestWeightKg.toFixed(1)}kg` : ''}</span>`
    )
    .join('');
  const cropChips = col.crops
    .map(
      (c) =>
        `<span style="display:inline-flex;align-items:center;gap:3px;padding:3px 7px;border-radius:999px;font-size:10.5px;font-weight:700;background:${c.discovered ? '#fefce8' : '#f1f5f9'};color:${c.discovered ? '#a16207' : '#94a3b8'};border:1px solid ${c.discovered ? '#fde68a' : '#e2e8f0'};">${c.discovered ? c.emoji : '❓'} ${c.discovered ? c.name : '???'}</span>`
    )
    .join('');
  const heartItems = col.hearts
    .filter((h) => h.unlocked)
    .map(
      (h) =>
        `<div style="font-size:10.5px;color:#9d174d;padding:2px 0;">♥ <b>${h.npcName}</b> — ${h.title}</div>`
    )
    .join('');

  return `
    <div class="task-history" style="margin-top:8px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;">
        <div class="task-history-title" style="margin:0;">📖 Buku Koleksi / Album RT 04</div>
        <span style="font-size:11px;font-weight:800;color:#0f766e;">${col.totalFound}/${col.totalItems} (${col.percent}%)</span>
      </div>
      <div style="font-size:10.5px;font-weight:700;color:#475569;margin-bottom:4px;">🐟 Ikan Danau (${col.fishFound}/${col.fishTotal})</div>
      <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px;">${fishChips}</div>
      <div style="font-size:10.5px;font-weight:700;color:#475569;margin-bottom:4px;">🥬 Panen Kebun (${col.cropsFound}/${col.cropsTotal})</div>
      <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px;">${cropChips}</div>
      <div style="font-size:10.5px;font-weight:700;color:#475569;margin-bottom:3px;">♥ Kenangan Heart Events (${col.heartsFound}/${col.heartsTotal})</div>
      ${heartItems || '<div style="font-size:10.5px;color:#94a3b8;">Beri bingkisan favorit ke warga RT 04 untuk membuka kenangan Heart Event!</div>'}
      ${(() => {
        const bdayMemories: string[] = ensureStoryProgress(st).birthdayMemories ?? [];
        if (bdayMemories.length === 0) return '';
        return `<div style="font-size:10.5px;font-weight:700;color:#475569;margin:6px 0 3px;">🎂 Kartu Kenangan Ulang Tahun (${bdayMemories.length})</div>` +
          bdayMemories.map((m: string) => `<div style="font-size:10.5px;color:#be185d;padding:2px 0;">🎂 ${escapeHtml(m)}</div>`).join('');
      })()}
      <div style="font-size:10.5px;font-weight:700;color:#475569;margin:6px 0 4px;">★ Favorit Bingkisan Warga & Penghuni</div>
      <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px;">
        ${col.npcFavorites
          .map(
            (fav) =>
              `<span style="display:inline-flex;align-items:center;gap:3px;padding:3px 7px;border-radius:999px;font-size:10px;font-weight:700;background:${fav.discovered ? '#fdf2f8' : '#f1f5f9'};color:${fav.discovered ? '#9d174d' : '#64748b'};border:1px solid ${fav.discovered ? '#fbcfe8' : '#e2e8f0'};"><b>${escapeHtml(fav.npcName)}:</b> ${escapeHtml(fav.favoriteLabel)}</span>`
          )
          .join('')}
      </div>
      <div style="font-size:10.5px;font-weight:700;color:#475569;margin:6px 0 4px;">🏆 Milestone Koleksi Album RT 04</div>
      <div style="display:flex;flex-direction:column;gap:5px;">
        ${col.milestones
          .map((m) => {
            const btn = m.claimed
              ? `<span style="font-size:10.5px;font-weight:800;color:#15803d;">✅ Diklaim</span>`
              : m.unlocked
                ? `<button type="button" data-claim-album-milestone="${m.def.id}" class="btn-primary" style="padding:4px 8px;font-size:10.5px;">🎁 Klaim</button>`
                : `<span style="font-size:10px;color:#94a3b8;">Butuh ${m.def.requiredPercent}%</span>`;
            return `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:5px 7px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;">
                <div style="min-width:0;">
                  <div style="font-size:11px;font-weight:800;color:#0f172a;">${escapeHtml(m.def.title)}</div>
                  <div style="font-size:10px;color:#475569;">${formatRp(m.def.rewardMoney)} · Rep +${m.def.rewardReputation} · ${escapeHtml(m.def.collectorBonusLabel)}</div>
                </div>
                <div style="flex-shrink:0;">${btn}</div>
              </div>`;
          })
          .join('')}
      </div>
    </div>`;
}


/**
 * Kartu Target Akhir (P4-21 & P4-22): target lanjutan setelah seluruh fasilitas kos
 * terbuka, dan target "Legenda" setelah semua 100 bab cerita tuntas. Opsional & tidak
 * menghukum pemain yang berhenti — hanya memberi arah jangka panjang.
 */
export function renderEndgameCard(st: GameState): string {
  const plan = getEndgamePlan(st);
  if (plan.phase === 'locked') return '';

  const rows = plan.goals
    .map((g) => {
      const def = g.def;
      const action = g.claimed
        ? '<span class="task-endgame-done">✅ Diklaim</span>'
        : g.done
          ? `<button type="button" class="task-challenge-claim" data-claim-endgame="${def.id}">${def.costRp ? `Danai ${formatRp(def.costRp)}` : def.rewardBaseRp > 0 ? `🎁 Klaim ${formatRp(def.rewardBaseRp)}` : '🏆 Klaim tanda jasa'}</button>`
          : `<span class="task-endgame-hint">${g.progress}/${def.target} ${escapeHtml(def.unit)}</span>`;
      return `
        <div class="task-endgame-row${g.claimed ? ' claimed' : g.done ? ' ready' : ''}">
          <div class="task-endgame-copy">
            <div class="task-endgame-title">${def.icon} ${escapeHtml(def.title)}</div>
            <div class="task-endgame-desc">${escapeHtml(def.desc)}</div>
            <div class="task-endgame-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${def.target}" aria-valuenow="${g.progress}" aria-label="${escapeHtml(def.title)}: ${g.progress} dari ${def.target} ${escapeHtml(def.unit)}">
              <span style="width:${g.percent}%"></span>
            </div>
            <div class="task-endgame-reward">${def.costRp ? `Biaya ${formatRp(def.costRp)} · Tanda jasa proyek` : def.rewardBaseRp > 0 ? `Hadiah ${formatRp(def.rewardBaseRp)}` : 'Tanda jasa'}${def.rewardRating > 0 ? ` · +${def.rewardRating}★` : ''}${def.rewardReputation > 0 ? ` · Rep +${def.rewardReputation}` : ''}</div>
          </div>
          <div class="task-endgame-action">${action}</div>
        </div>`;
    })
    .join('');

  return `
    <div class="task-endgame-card">
      <div class="task-endgame-head">
        <span class="task-endgame-heading">🏆 ${escapeHtml(plan.headline)}</span>
        <span class="task-endgame-phase">${plan.phase === 'post_max' ? 'Legenda' : 'Fasilitas lengkap'}</span>
      </div>
      ${plan.phase === 'post_max' ? `<details class="mini-fold"><summary>✉ Surat untuk Ayah dan Ibu</summary>${letter(st)}</details>${pathPicker(st, plan)}` : ''}
      <div class="task-endgame-note">${escapeHtml(plan.note)}</div>
      ${rows}
    </div>`;
}
