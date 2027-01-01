import type { GameState } from '../types.ts';
import { paths } from '../story/legacy.ts';
import { getEndgamePlan, type EndgamePlan } from '../game/core/endgameGoals.ts';
import { escapeHtml } from './html.ts';

export function letter(st: GameState) {
  const memory = st.story?.finale;
  const line = st.introNarrative?.motivation === 'sukses'
    ? 'Dulu aku ingin membuktikan usahaku bisa berhasil. Tadi Bu Dewi titip nasi untuk anak kos yang baru pulang kerja. Rasanya itu juga layak masuk buku untung kita.'
    : st.introNarrative?.motivation === 'awal_baru'
      ? 'Dulu aku pulang mencari tempat untuk memulai lagi. Malam ini, waktu ada yang berseru “Aku pulang!” dari gerbang, aku ikut menjawab dari teras.'
      : 'Kunci yang kalian tinggalkan masih kusimpan. Dulu kupikir tugasku menjaga tiga kamar. Ternyata yang paling kurindukan justru suara sandal di depan pintunya.';
  const stats = memory
    ? 'Hari ke-' + memory.day + ' · ' + memory.served + ' penghuni terlayani · ' + memory.alumni + ' alumni · ' + memory.stories + ' kisah tuntas'
    : '100 bab tuntas · ' + st.tenantsServed + ' penghuni terlayani sejauh ini';
  return `<div class="dialog-bubble"><b>Surat dari ${escapeHtml(String(memory?.name || st.kosName))}</b>
    <p>Ayah, Ibu,</p><p>${line}</p><p>Ada yang sudah pindah, ada yang masih di sini. Besok pagi gerbang ini akan kubuka lagi, seperti yang kalian ajarkan.</p>
    <small>${escapeHtml(stats)}</small></div>`;
}

export function pathPicker(st: GameState, plan: EndgamePlan = getEndgamePlan(st)) {
  if (plan.phase !== 'post_max') return '';
  return `<p>Pilih fokus berikutnya. Bisa diganti di HP → Tugas → Koleksi.</p>
    <div style="display:flex;flex-wrap:wrap;gap:6px">${paths.map(path => {
      const goals = plan.goals.filter(g => path.goals.some(id => id === g.def.id));
      const count = goals.filter(g => g.claimed).length;
      const selected = path.id === st.story?.legacyPath;
      return `<button type="button" class="${selected ? 'btn-success' : 'btn-secondary'}" style="flex:1 1 110px;min-height:44px" data-legacy="${path.id}" aria-pressed="${selected}">${selected ? '✓ ' : ''}${path.title} · ${count}/${goals.length}</button>`;
    }).join('')}</div>
    ${paths.filter(p => p.goals.every(id => plan.goals.some(g => g.def.id === id && g.claimed)))
      .map(p => `<p>🏅 ${p.title} · ${p.thanks}</p>`).join('')}`;
}

export function nextStep(st: GameState) {
  const next = getEndgamePlan(st).next;
  return next ? next.def.title + ' · ' + (next.done ? (next.def.costRp ? 'Bisa didanai' : 'Siap diklaim') : next.progress + '/' + next.def.target) : 'Semua target Legenda tuntas. Nikmati hari-hari di kampung!';
}
