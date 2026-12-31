// Kartu "Retensi & Motivasi Bermain" di HP Juragan → Tugas (P4-46..P4-54):
// evaluasi offline income kamar/Laundry/penunggak/batas 8 jam, hadiah login 7 hari,
// skala hadiah login, tantangan mingguan late game, & ringkasan target saat kembali.
// Hanya merender HTML dari angka modul murni; tanpa alokasi di render loop.

import type { GameState } from '../../types.ts';
import { escapeHtml } from '../html.ts';
import { evaluateOfflineIncomeBalance } from '../../game/core/retentionAudit.ts';
import {
  evaluateDailyLoginRewards,
  evaluateLoginRewardProgression,
} from '../../game/core/loginRewardAudit.ts';
import { evaluateWeeklyChallengeLateGame } from '../../game/core/weeklyChallengeRules.ts';
import { buildReturnSummary } from '../../game/core/returnSummary.ts';

/** Kartu ringkas evaluasi retensi & motivasi bermain di HP Juragan → Tugas. */
export function renderRetentionEvalCard(st: GameState): string {
  const offline = evaluateOfflineIncomeBalance(st);
  const login = evaluateDailyLoginRewards();
  const progression = evaluateLoginRewardProgression(st);
  const weekly = evaluateWeeklyChallengeLateGame(st);

  return `<details class="hp-card"><summary>📈 Evaluasi Retensi & Motivasi Bermain</summary>
      <p><b>💤 Offline kamar per jam:</b> ${escapeHtml(offline.room.summary).replaceAll('/', '/<wbr>')}<br><small>${escapeHtml(offline.room.advice)}</small></p>
      <p><b>🧺 Offline Laundry per jam:</b> ${escapeHtml(offline.laundry.summary)}<br><small>${escapeHtml(offline.laundry.advice)}</small></p>
      <p><b>💸 Penghuni menunggak:</b> ${escapeHtml(offline.arrears.summary)}<br><small>${escapeHtml(offline.arrears.advice)}</small></p>
      <p><b>⏱️ Batas offline 8 jam:</b> ${escapeHtml(offline.cap.summary)}<br><small>${escapeHtml(offline.cap.advice)}</small></p>
      <p><b>🎁 Hadiah login 7 hari:</b> ${escapeHtml(login.summary)}<br><small>${escapeHtml(login.advice)}</small></p>
      <p><b>📊 Skala hadiah login:</b> ${escapeHtml(progression.summary)}<br><small>${escapeHtml(progression.advice)}</small></p>
      <p><b>🏆 Tantangan mingguan late game:</b> ${escapeHtml(weekly.summary)}<br><small>${escapeHtml(weekly.advice)}</small></p>
      <small>${escapeHtml(offline.warungNote)}</small>
    </details>`;
}

/** Blok ringkas "Target Berikutnya" untuk modal selamat datang kembali (P4-52). */
export function renderReturnTargetBlock(st: GameState): string {
  const summary = buildReturnSummary(st);
  if (summary.items.length === 0) return '';
  const rows = summary.items
    .map(
      (item) =>
        `<li><b>${item.icon} ${escapeHtml(item.title)}</b><br><span style="font-size:11.5px;">${escapeHtml(item.detail)}</span><br><small>${escapeHtml(item.menuHint)}</small></li>`
    )
    .join('');
  return `<div class="dialog-bubble" style="margin-bottom:8px;">
      <strong>${escapeHtml(summary.headline)}</strong>
      <ul style="margin:4px 0 0;padding-left:16px;font-size:12px;">${rows}</ul>
    </div>`;
}
