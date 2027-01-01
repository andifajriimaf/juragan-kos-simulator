import { createInitialState } from '../src/game/save/saveState.ts';
import { worldPoint } from '../src/game/core/ownerDecor.ts';
import { ensureLeftLotGarden } from '../src/game/sideZone/gardenRules.ts';
import { ensureLeftLotFishing } from '../src/game/sideZone/fishingRules.ts';
import { useHomeItem } from '../src/ui/interactions/ownerActivity.ts';

export function checkKitchen(check) {
  const state = createInitialState();
  state.energy = 50;
  ensureLeftLotGarden(state).harvestStock = { tomat: 2 };
  ensureLeftLotFishing(state).fishStock = { nila: 2 };
  const kitchen = { id: 'kitchen', x: 0, z: 0, turn: 0 };
  const stove = { ...kitchen, id: 'owned-1', sku: 'stove' };
  const body = document.getElementById('modal-body');
  const backdrop = document.getElementById('modal-backdrop');
  const title = document.getElementById('modal-title');
  const oldTitle = title.textContent;
  let saves = 0;
  const host = {
    state, controls: { playerPos: worldPoint(kitchen, 0, 0) },
    layout: { items: [kitchen, stove], partitions: [], snapshot: () => ({ kitchen }) },
    open(name, html) {
      title.textContent = name;
      body.innerHTML = html;
      backdrop.classList.remove('hidden');
    },
    close() { backdrop.classList.add('hidden'); },
    save() { saves++; },
  };
  const get = selector => body.querySelector(selector);
  let cleanup;
  try {
    host.controls.playerPos.x += 5;
    useHomeItem(host, 'home-kitchen');
    check(!get('.home-kitchen'), 'Dapur tidak bisa dipakai dari jauh');
    host.controls.playerPos.x -= 5;
    cleanup = useHomeItem(host, 'home-kitchen');
    check(body.querySelectorAll('[data-recipe]').length === 10, 'Buku resep di dapur');
    get('[data-recipe="9"]').click();
    check(!get('[data-meal]') && get('.recipe-detail').innerText.includes('Mbah Darmi'), 'Petunjuk resep rahasia');
    get('[data-recipe="6"]').click();
    for (const el of body.querySelectorAll('.home-kitchen, .home-kitchen nav, .recipe-detail, [data-meal], [data-recipe]')) {
      check(el.scrollWidth <= el.clientWidth + 1 && el.offsetHeight >= 44, 'Tampilan resep ' + el.className);
    }
    const eat = get('[data-meal="eat"]');
    eat.click();
    eat.click();
    check(saves === 1 && state.energy > 50 && state.leftLotGarden.harvestStock.tomat === 1 &&
      state.leftLotFishing.fishStock.nila === 1, 'Masak sekali dari tas');
    get('#recipe-return').click();
    check(title.textContent.includes('1/10') && !get('[data-meal]'), 'Catatan masak hari ini');
    cleanup();
    host.close();
    body.replaceChildren();
    cleanup = useHomeItem(host, 'home-owned-1');
    check(get('.home-kitchen') && !get('[data-meal]'), 'Kompor dan meja dapur berbagi jatah');
  } finally {
    cleanup?.();
    host.close();
    body.replaceChildren();
    title.textContent = oldTitle;
  }
}
