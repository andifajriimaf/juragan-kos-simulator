import type { GameState } from '../../types.ts';
import { identities, identityPlan, isIdentity } from '../../game/core/kosIdentity.ts';

export function identityCard(st: GameState) {
  const { paths, next } = identityPlan(st);
  const active = isIdentity(st.kosIdentity) ? identities[st.kosIdentity] : undefined;
  const focus = isIdentity(st.kosFocus) ? identities[st.kosFocus] : undefined;
  const rows = paths.map(({ id, score, ready, rules }) => {
    const info = identities[id];
    const selected = st.kosFocus === id;
    return `<details class="kos-path" name="kos-path">
      <summary><span>${info.icon} ${info.title}</span><b>${selected ? '♥ ' : ''}${ready ? '✓' : score + '/3'}</b></summary>
      <div><b>${info.benefit}</b>
        ${rules.map(([label, met]) => `<p>${met ? '✓' : '○'} ${label}</p>`).join('')}
        <button class="btn-success" data-kos-focus="${selected ? 'auto' : id}">${selected ? 'Kembali otomatis' : 'Prioritaskan ' + info.title}</button>
      </div>
    </details>`;
  }).join('');
  return `<details class="kos-identity">
    <summary><b>${active ? active.icon + ' Kos ' + active.title : '🌱 Identitas kos'}</b><span>›</span></summary>
    <div>
      ${active ? `<b>Hari ini · ${active.benefit}</b>` : ''}
      <p>Penuhi 3 syarat untuk mengaktifkan satu bonus tiap pagi. Pilih favorit jika beberapa cocok.</p>
      <p>♥ ${focus?.title ?? 'Otomatis'} · Besok ${next ? identities[next].title : 'belum ada bonus'}</p>
      ${rows}
    </div>
  </details>`;
}
