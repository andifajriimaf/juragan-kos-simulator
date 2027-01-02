import { buyCatGood, catGoods, catRoutine, feedHomeCat, type CatGood } from '../../game/core/homeCat.ts';
import { formatRp } from '../../data/data.ts';
import type { PlantsPetsAndNpcsHost } from '../interactions/plantsPetsAndNpcs.ts';
import { escapeHtml } from '../html.ts';
import { sfx } from '../../audio/index.ts';

export function openCatCare(host: PlantsPetsAndNpcsHost, pet: () => void) {
  const st = host.currentState();
  const name = st.petCatName || 'Oyen';
  const fed = st.catFedDay === st.day;
  const rest = { door: 'Menunggu di pintu', sofa: 'Tidur siang', bed: 'Istirahat dekat kasur', yard: 'Main di halaman' };
  const offer = (id: CatGood, owned?: boolean) => {
    const item = catGoods[id];
    return `<button type="button" class="shop-tab" style="min-height:44px;white-space:normal" data-care="${id}"
      ${owned || st.money < item.price ? 'disabled' : ''}>${item.label}<br>${owned ? 'Sudah di rumah ✓' : formatRp(item.price)}</button>`;
  };
  host.openCatMenu('Teman kecil di rumah', `
    <section data-cat-care style="text-align:center;color:#67472f;line-height:1.4">
      <b>🐾 ${escapeHtml(name)} · ${rest[catRoutine(st.timeOfDay)]}</b>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0">
        <button type="button" class="btn-primary" data-care="pet" style="min-height:44px">Elus ${st.petCatPettedDay === st.day ? '♡' : ''}</button>
        <button type="button" class="btn-primary" data-care="feed" style="min-height:44px" ${fed ? 'disabled' : ''}>${fed ? 'Kenyang ✓' : 'Beri makan'}</button>
        ${offer('bed', st.catBed)}${offer('bowl', st.catBowl)}
      </div>
      <small>Makan gratis sekali sehari · Main di halaman pukul 16–18</small>
    </section>`);
  const root = document.querySelector<HTMLElement>('#modal-body [data-cat-care]');
  if (!root) return;
  root.onclick = event => {
    const button = event.target instanceof Element ? event.target.closest('button') : null;
    if (!button || button.disabled || !root.isConnected || host.currentState() !== st || !st.hasPetCat) return;
    const action = button.dataset.care;
    if (action === 'pet') {
      root.onclick = null;
      host.closeModal();
      pet();
    } else if (action === 'feed' && feedHomeCat(st)) {
      host.closeModal();
      host.playPlayerGesture('pet', 1.2);
      host.feedPetCat();
      host.toast(`${name} makan lahap. Perutnya sudah kenyang!`);
      host.syncAndSave();
    } else if ((action === 'bed' || action === 'bowl') && buyCatGood(st, action)) {
      const item = catGoods[action];
      host.logBankTx(item.label + ' kucing', -item.price, 'belanja');
      sfx.playCash();
      host.syncAndSave();
      openCatCare(host, pet);
    }
  };
}
