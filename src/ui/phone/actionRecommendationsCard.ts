// D-31: Kartu "Rekomendasi Tindakan" di Beranda HP Juragan.
// Menampilkan satu rekomendasi teratas di ringkasan; buka untuk melihat daftar
// lengkap & tombol langsung menuju aplikasi/aksi terkait.

import type { GameState } from '../../types.ts';
import { getActionRecommendations } from '../../game/core/actionRecommendations.ts';
import { escapeHtml } from '../html.ts';

/** HTML kartu rekomendasi tindakan (string kosong bila kondisi kos aman). */
export function renderActionRecommendationsCard(st: GameState): string {
  const recs = getActionRecommendations(st, 3);
  if (recs.length === 0) return '';
  const top = recs[0];
  const rows = recs
    .map((rec) => {
      const targetAttr =
        rec.roomId !== undefined
          ? rec.app === 'rooms' ? `data-map-room="${rec.roomId}"` : `data-rec-app="${rec.app}" data-rec-room="${rec.roomId}"`
          : `data-app="${rec.app}"`;
      const aria = escapeHtml(rec.actionLabel);
      return `<div class="phone-rec-row" data-rec-id="${escapeHtml(rec.id)}">
        <div class="phone-rec-copy">
          <strong>${escapeHtml(`${rec.icon} ${rec.title}`)}</strong>
          <span>${escapeHtml(rec.reason)}</span>
        </div>
        <button type="button" class="phone-ops-mini-btn phone-rec-go" ${targetAttr} aria-label="${aria}" title="${aria}">→</button>
      </div>`;
    })
    .join('');
  return `<details class="hp-card phone-rec-card" data-action-recs="1" data-phone-section="recommendations">
    <summary>🎯 Rekomendasi: <b>${escapeHtml(`${top.icon} ${top.title}`)}</b></summary>
    <div class="phone-rec-list">${rows}</div>
  </details>`;
}
