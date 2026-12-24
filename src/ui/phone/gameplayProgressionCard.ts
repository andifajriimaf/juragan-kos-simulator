// Kartu Tujuan Setelah Tutorial (B-12) & Evaluasi Gameplay/Progresi (B-11..B-20)
// di HP Juragan → Tugas. Hanya merender HTML dari modul murni; tanpa alokasi
// di render loop dan tanpa menyentuh atribut yang dihitung tes tugas harian.

import type { GameState } from '../../types.ts';
import { escapeHtml } from '../html.ts';
import {
  buildPostTutorialObjectives,
  evaluateFirst30Minutes,
} from '../../game/core/firstSessionAudit.ts';
import {
  evaluateDailyRepetition,
  evaluateLongTermConsequences,
  evaluateRentWaitingActivities,
} from '../../game/core/playLoopAudit.ts';
import { evaluateContextualEvents } from '../../game/core/contextualEvents.ts';
import { evaluateWeeklyChallengeDynamism } from '../../game/core/weeklyChallengeRules.ts';
import {
  evaluateLateGameActivities,
  evaluateLevelUnlockPacing,
  evaluatePostMaxAchievements,
} from '../../game/core/lateGameProgressAudit.ts';

const CHIP =
  'display:inline-flex;align-items:center;gap:3px;padding:3px 7px;border-radius:999px;font-size:10px;font-weight:700;';

/** B-12: kartu tujuan utama setelah tutorial selesai (tampil di HP → Tugas). */
export function renderPostTutorialCard(st: GameState): string {
  const obj = buildPostTutorialObjectives(st);
  if (!obj.visible) return '';

  const goalRows = [...obj.goals].sort((a, b) => Number(a.done) - Number(b.done))
    .slice(0, 4)
    .map((g) => {
      const isPrimary = obj.primary?.id === g.id;
      return `
        <div class="gp-goal-row" style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;padding:5px 7px;border-radius:8px;margin-top:4px;background:${g.done ? '#f0fdf4' : isPrimary ? '#fffbeb' : '#ffffff'};border:1px solid ${g.done ? '#86efac' : isPrimary ? '#fcd34d' : '#e2e8f0'};">
          <div style="min-width:0;font-size:11px;line-height:1.35;color:#1e293b;">
            <b>${g.done ? '✅' : g.icon} ${escapeHtml(g.title)}</b>${isPrimary ? ' <span style="font-size:9px;font-weight:800;color:#b45309;">FOKUS</span>' : ''}<br/>
            <span style="font-size:10px;color:#475569;">${escapeHtml(g.detail)}</span><br/>
            <span style="font-size:9.5px;color:#64748b;">${escapeHtml(g.menuHint)}</span>
          </div>
          <span style="font-size:10px;font-weight:800;color:${g.done ? '#15803d' : '#0f172a'};white-space:nowrap;">${escapeHtml(g.progress)}</span>
        </div>`;
    })
    .join('');

  return `
    <div class="bill-card gp-posttut-card" style="background:#fffdf5;border-color:#fde68a;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
        <b style="font-size:12px;color:#78350f;">${escapeHtml(obj.headline)}</b>
        <span style="font-size:10px;font-weight:700;color:#92400e;">${obj.primary ? 'Langkah berikutnya' : 'Semua tuntas'}</span>
      </div>
      <div style="font-size:10.5px;line-height:1.4;color:#57534e;margin-top:3px;">${escapeHtml(obj.summary)}</div>
      ${goalRows}
      <div style="font-size:10px;line-height:1.4;color:#92400e;font-weight:700;margin-top:5px;">${escapeHtml(obj.advice)}</div>
    </div>`;
}

/** B-11..B-20: kartu evaluasi gameplay & progresi (dilipat) di HP → Tugas. */
export function renderGameplayProgressionCard(st: GameState): string {
  const first30 = evaluateFirst30Minutes(st);
  const postTut = buildPostTutorialObjectives(st);
  const repetition = evaluateDailyRepetition(st);
  const contextual = evaluateContextualEvents(st);
  const longTerm = evaluateLongTermConsequences(st);
  const rentWait = evaluateRentWaitingActivities(st);
  const unlockPace = evaluateLevelUnlockPacing(st);
  const weeklyDyn = evaluateWeeklyChallengeDynamism(st);
  const lateActivities = evaluateLateGameActivities(st);
  const postMax = evaluatePostMaxAchievements(st);

  const first30Chips = first30.milestones
    .map(
      (ms) =>
        `<span style="${CHIP}background:${ms.done ? '#dcfce7' : '#f1f5f9'};color:${ms.done ? '#166534' : '#64748b'};border:1px solid ${ms.done ? '#86efac' : '#e2e8f0'};">${ms.done ? '✓' : '▫'} ${ms.icon} ${escapeHtml(ms.label)}</span>`
    )
    .join('');

  const contextRows = contextual.rows
    .filter((r) => r.available)
    .map(
      (r) =>
        `${r.icon} ${escapeHtml(r.title)} (${r.polarity === 'negative' ? 'negatif' : 'positif'} · ${r.chancePct}%)`
    )
    .join(' · ');

  const longTermRows = longTerm.rows
    .map(
      (r) =>
        `<span style="${CHIP}background:${r.status === 'risiko' ? '#fee2e2' : r.status === 'waspada' ? '#fef3c7' : '#dcfce7'};color:${r.status === 'risiko' ? '#991b1b' : r.status === 'waspada' ? '#92400e' : '#166534'};">${r.icon} ${escapeHtml(r.label)}: ${r.status}</span>`
    )
    .join('');

  const waitTenants = rentWait.waitingTenants
    .map(
      (t) =>
        `${escapeHtml(t.name)} (K.${t.roomId}) · ${escapeHtml(t.status)}${t.daysLeft !== null ? ` ${t.daysLeft} hr` : ''}`
    )
    .join(' · ');
  const waitActivities = rentWait.activities
    .filter((a) => a.available)
    .slice(0, 5)
    .map((a) => `${a.icon} ${escapeHtml(a.label)}`)
    .join(' · ');

  const lateRows = lateActivities.rows
    .map(
      (r) =>
        `<span style="${CHIP}background:${r.unlocked ? '#ecfdf5' : '#f8fafc'};color:${r.unlocked ? '#047857' : '#94a3b8'};border:1px solid ${r.unlocked ? '#a7f3d0' : '#e2e8f0'};">${r.unlocked ? '✓' : '▫'} ${r.icon} ${escapeHtml(r.label)}</span>`
    )
    .join('');

  return `<details class="hp-card"><summary>🎮 Panduan perkembangan kos</summary>
      <details class="hp-card"><summary>Langkah awal</summary>
      <p><b>⏱️ 30 menit pertama:</b> ${escapeHtml(first30.summary)}<br><small>${first30Chips}</small><br>${escapeHtml(first30.advice)}</p>
      <p><b>🎯 Tujuan setelah tutorial:</b> ${escapeHtml(postTut.summary)}<br><small>${escapeHtml(postTut.advice)}</small></p>
      </details>
      <details class="hp-card"><summary>Keseharian &amp; penghuni</summary>
      <p><b>🔁 Variasi aktivitas harian:</b> ${escapeHtml(repetition.verdict)}<br>${escapeHtml(repetition.summary)}<br><small>${escapeHtml(repetition.advice)}</small></p>
      <p><b>🎲 Kejadian acak kontekstual:</b> ${escapeHtml(contextual.verdict)}<br>${escapeHtml(contextual.summary)}${contextRows ? `<br><small>${escapeHtml(contextRows)}</small>` : ''}<br>${escapeHtml(contextual.advice)}</p>
      <p><b>📈 Konsekuensi jangka panjang:</b> ${escapeHtml(longTerm.verdict)}<br>${escapeHtml(longTerm.summary)}<br><small>${longTermRows}</small><br>${escapeHtml(longTerm.advice)}</p>
      <p><b>⏳ Aktivitas menunggu pembayaran sewa:</b><br>${escapeHtml(rentWait.summary)}${waitTenants ? `<br><small>Menunggu: ${escapeHtml(waitTenants)}</small>` : ''}${waitActivities ? `<br><small>Tersedia: ${escapeHtml(waitActivities)}</small>` : ''}<br>${escapeHtml(rentWait.advice)}</p>
      </details>
      <details class="hp-card"><summary>Ekspansi &amp; tantangan</summary>
      <p><b>🎚️ Kecepatan level &amp; pembukaan fitur:</b> ${escapeHtml(unlockPace.verdict)}<br>${escapeHtml(unlockPace.summary)}<br>${escapeHtml(unlockPace.advice)}</p>
      <p><b>⚡ Tantangan mingguan dinamis:</b> ${escapeHtml(weeklyDyn.verdict)}<br>${escapeHtml(weeklyDyn.summary)}<br><small>${escapeHtml(weeklyDyn.advice)}</small></p>
      <p><b>🏙️ Aktivitas setelah semua kamar &amp; usaha terbuka:</b> ${escapeHtml(lateActivities.verdict)}<br>${escapeHtml(lateActivities.summary)}<br><small>${lateRows}</small><br>${escapeHtml(lateActivities.advice)}</p>
      <p><b>🏆 Target jangka panjang pasca level maksimal:</b> ${postMax.active ? 'aktif' : 'belum terbuka'}<br>${escapeHtml(postMax.summary)}<br><small>${escapeHtml(postMax.advice)}</small></p>
      </details>
    </details>`;
}
