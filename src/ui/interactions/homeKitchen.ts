import './homeKitchen.css';
import { playActionJuice } from '../hud/actionJuice.ts';
import type { GameState } from '../../types.ts';
import type { Layout } from '../../game/core/ownerDecor.ts';
import { cookAtHome, kitchenMenu } from '../../game/core/homeCooking.ts';

interface KitchenHost {
  state: GameState;
  layout: { snapshot(): Layout };
  open(title: string, html: string): void;
  close(): void;
  save(): void;
}

type Menu = ReturnType<typeof kitchenMenu>;

function detail(item: Menu[number]) {
  const { recipe, hint, ingredients, served, ready, energy, guests, happiness } = item;
  const stock = ingredients.map(i =>
    `<div class="recipe-stock"><span>${i.name}</span><b>${i.count ? i.count + '/1' : '0/1 · ' + i.source}</b></div>`
  ).join('');
  const reason = served ? 'Sudah masak hari ini. Sampai besok, ya!'
    : !ready ? 'Lengkapi bahan dari kebun atau danau.'
    : !energy && !guests ? 'Energi penuh. Belum ada penghuni yang butuh sajian.'
    : 'Masak sekali sehari.';
  return `<section class="recipe-detail">
    <strong>${recipe.name}</strong>
    ${hint ? `<p>🔒 ${hint}</p>` : `
      ${stock || '<p>Bahan dapur tersedia · Gratis</p>'}
      ${stock ? '<small>Pakai 1 dari tiap bahan biasa di tas.</small>' : ''}
      <p>${reason}</p>
      ${!served && ready ? `<button data-meal="eat" ${energy ? '' : 'disabled'}>${energy ? 'Masak & makan · +' + energy + ' energi' : 'Energi penuh'}</button>
        ${guests ? `<button data-meal="share">Bagikan · +${happiness} kepuasan</button>` : ''}` : ''}
      ${item.favorites.length ? '<small>Favorit K. ' + item.favorites.join(', ') + ' · +2 kepuasan ekstra</small>' : ''}
      ${item.cooked ? `<small>✓ ${recipe.note}</small>` : ''}`}
  </section>`;
}

export function openHomeKitchen(host: KitchenHost) {
  const { state, layout } = host;
  const day = state.day;
  let active = true;
  function show(selected = 0, offset = 0) {
    const menu = kitchenMenu(state, layout.snapshot());
    const item = menu[selected];
    const count = menu.filter(entry => entry.cooked).length;
    const list = menu.map(({ recipe, cooked, hint, ready }, i) => `
      <button data-recipe="${i}" aria-pressed="${selected === i}">
        <span>${recipe.icon}</span><span>${recipe.name}</span><b>${cooked ? '✓' : hint ? '🔒' : ready ? '•' : ''}</b>
      </button>`).join('');
    host.open('Buku resep · ' + count + '/' + menu.length,
      `<div class="home-kitchen"><nav aria-label="Pilih resep">${list}</nav>${detail(item)}</div>`);
    const root = document.querySelector<HTMLElement>('#modal-body .home-kitchen');
    const nav = root?.querySelector('nav');
    if (!root || !nav) return;
    nav.scrollTop = offset;
    root.onclick = e => {
      if (!active || !root.isConnected || !(e.target instanceof Element)) return;
      const button = e.target.closest('button');
      if (!button || button.disabled) return;
      if (button.dataset.recipe !== undefined) {
        show(Number(button.dataset.recipe), nav.scrollTop);
        return;
      }
      const mode = button.dataset.meal;
      const listOffset = nav.scrollTop;
      if (mode !== 'eat' && mode !== 'share') return;
      const result = cookAtHome(state, layout.snapshot(), day, item.recipe.id, mode);
      if (!result) return show(selected, listOffset);
      host.save();
      playActionJuice({ text: mode === 'eat' ? '+' + result.energy + ' energi' : 'Makan bersama', tone: 'harvest', hapticMs: 14 });
      const reward = mode === 'eat' ? 'Energi +' + result.energy + ' · ' + state.energy + '/100'
        : 'Dibagi ke penghuni · Kepuasan +' + result.happiness + (result.favorites.length ? ' · favorit +2 ekstra' : '') + ' (maks. 100)';
      const collection = result.cooked ? '' : count + 1 === menu.length
        ? 'Buku resep lengkap! Semua menu sudah dicoba.'
        : 'Resep baru tercatat · ' + (count + 1) + '/' + menu.length;
      host.open(item.recipe.icon + ' ' + item.recipe.name,
        `<div class="kitchen-served"><b>${reward}</b><p>${item.recipe.note}</p>
          ${result.sharedHarvest ? '<p>Hasil kebun atau danau dibagikan · Loyalitas +2 hari ini dan besok (maks. 100)</p>' : ''}
          ${collection ? `<p>✓ ${collection}</p>` : ''}
          <button id="recipe-return">Buku resep</button> <button id="home-done">Selesai</button>
        </div>`);
      const back = document.getElementById('recipe-return');
      const done = document.getElementById('home-done');
      if (back) back.onclick = () => { if (active && back.isConnected) show(selected, listOffset); };
      if (done) done.onclick = host.close;
    };
  }
  show();
  return () => { active = false; };
}
