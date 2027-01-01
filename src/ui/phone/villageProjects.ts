import { formatRp } from '../../data/data.ts';
import { projects, villageProgress } from '../../game/core/villageProjects.ts';
import type { GameState } from '../../types.ts';

export function villageCard(st: GameState): string {
  const { stage, next, early, canFund } = villageProgress(st);
  const current = projects[stage - 1];
  const offer = next && canFund ? `
    <details class="mini-fold"><summary>Patungan lebih awal · ${formatRp(next.price)}</summary>
      <p>Pak RT Hendra · “Kalau mau menunggu, warga akan menyelesaikannya gratis di level ${next.level}.”</p>
      <button type="button" class="btn-success" style="width:100%;min-height:44px" data-village-project="${next.level}" ${st.money < next.price ? 'disabled' : ''}>
      ${st.money < next.price ? 'Saldo belum cukup' : 'Bayar ' + formatRp(next.price) + ' · Sisa ' + formatRp(st.money - next.price)}</button>
    </details>` : '';
  return `<details class="mini-fold"><summary>🏡 Pembangunan RT 04 · ${stage}/${projects.length}</summary>
    ${current ? `<p>✓ ${current.title}${early ? ' · Patungan Juragan' : ''}<br>${current.description}</p>` : ''}
    ${next ? `<p><b>Gratis di level ${next.level} · ${next.title}</b><br>${next.description}</p>` : '<p>Semua proyek selesai. Terima kasih, Juragan!</p>'}
    ${offer}
    ${early && next ? '<p>Patungan berikutnya tersedia saat level ' + current.level + '.</p>' : ''}
    ${projects.slice(0, Math.max(0,stage-1)).map(p=>'<p>✓ ' + p.title + '</p>').join('')}
  </details>`;
}
