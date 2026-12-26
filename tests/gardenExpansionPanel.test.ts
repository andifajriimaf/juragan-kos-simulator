import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { ensureLeftLotGarden } from '../src/game/sideZone/gardenRules.ts';
import {
  unlockExpansionPlot,
  upgradeExpansionLand,
} from '../src/game/sideZone/leftLotExpansionRules.ts';
import {
  buildLeftLotExpansionPanel,
  type LeftLotExpansionPanelHost,
} from '../src/ui/modals/leftLotExpansionModal.ts';
import { GARDEN_EXPANSION_TAB } from '../src/ui/modals/leftLotGardenModal.ts';

function makePanelHost(state: GameState): LeftLotExpansionPanelHost {
  return {
    currentState: () => state,
    closeModal: () => {},
    logBankTx: () => {},
    toast: () => {},
    syncExpansionVisuals: () => {},
    syncShippingBinVisuals: () => {},
    syncAndSave: () => {},
    refreshPhone: () => {},
  };
}

describe('Tab Lahan Ekspansi di halaman Kebun KosKita', () => {
  it('terkunci menampilkan syarat & tombol beli, lalu terbuka bisa diperluas ke belakang sampai Lv.3', () => {
    const st = createInitialState();
    st.money = 10_000_000;
    const panelHost = makePanelHost(st);

    const locked = buildLeftLotExpansionPanel(panelHost, 'extra_veggie');
    assert.ok(locked.html.includes('id="exp-buy-btn"'));
    assert.ok(locked.html.includes('bedeng Kebun KosKita awal'));
    assert.ok(locked.html.includes('Lv.1 → Lv.3'));

    for (const p of ensureLeftLotGarden(st).plots) p.unlocked = true;
    const readyToBuy = buildLeftLotExpansionPanel(panelHost, 'extra_veggie');
    assert.ok(readyToBuy.html.includes('Beli Lahan'));

    assert.equal(unlockExpansionPlot(st, 'extra_veggie').ok, true);
    const unlocked = buildLeftLotExpansionPanel(panelHost, 'extra_veggie');
    assert.ok(unlocked.html.includes('Luas Lahan 1/3'));
    assert.ok(unlocked.html.includes('id="exp-land-upgrade-btn"'));
    assert.ok(unlocked.html.includes('id="exp-bag-btn"'));

    assert.equal(upgradeExpansionLand(st).ok, true);
    assert.equal(upgradeExpansionLand(st).ok, true);
    const maxed = buildLeftLotExpansionPanel(panelHost, 'extra_veggie');
    assert.ok(maxed.html.includes('Lahan sudah paling luas (Lv.3/3'));

    assert.equal(GARDEN_EXPANSION_TAB, 'expansion');
  });
});
