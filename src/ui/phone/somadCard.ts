import type { GameState } from '../../types.ts';
import { somadView } from '../../story/somad.ts';
import { escapeHtml } from '../html.ts';

export function somadCard(st: GameState): string {
  const view = somadView(st);
  if (!view) return '';
  const { record, offer, friendly, ready, progress } = view;
  const active = record.active;
  const duel = friendly ? 'Laga persahabatan' : 'Adu layanan';
  const teamGoal = 'Sapa warga, panen sayur, atau pancing ikan. Kumpulkan 4 aksi sejak menerima ajakan.';
  const duelGoal = offer.goal + (view.advanced ? ' dan tuntaskan semua keluhan aktif' : '') +
    ' dengan minimal 1 penghuni saat tidur, 2 dari 3 malam.';
  const body = active ? `
    <p><b>${active.path === 'duel' ? duel + ' · ' + offer.title : 'Kerja bakti RT'} · Hari ${st.day - active.start + 1}/3</b></p>
    <p>${active.path === 'duel' ? duelGoal : teamGoal}</p>
    <strong>${active.path === 'duel' ? active.points + '/2 malam · ' + (ready ? 'Siap malam ini' : 'Belum siap') : Math.min(4, progress) + '/4 aksi'}</strong>
    <p>Hasil lewat WA setelah tidur.</p>` : view.canStart ? `
    <p>“${offer.line} Atau kita bantu warga bareng?”</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <div style="flex:1 1 155px"><b>${offer.title}</b><p>${duelGoal}</p>
        <button class="btn-primary" style="width:100%;min-height:44px" data-somad="duel">${duel} · ${view.advanced ? '+0,08★' : '+0,05★'}</button></div>
      <div style="flex:1 1 155px"><b>Kerja bakti RT</b><p>${teamGoal}</p>
        <button class="btn-success" style="width:100%;min-height:44px" data-somad="team">Bantu · +3 puas · +0,02★</button></div>
    </div><p>Pilih satu untuk 3 hari mulai hari ini. Gagal tanpa denda. Akuisisi mengakhiri kegiatan.</p>`
    : `<p>Ajakan berikutnya hari ke-${record.nextDay}.</p>`;
  return `<div class="cal-detail-card"><b>Somad · ${record.wins} menang · ${record.projects} kerja sama</b>
    ${body}${record.result ? '<p>Kabar terakhir · ' + escapeHtml(record.result) + '</p>' : ''}</div>`;
}
