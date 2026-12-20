import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createInitialState } from '../src/game/save/saveState.ts';
import { computeHudAlerts } from '../src/game/economy/roomRent.ts';
import { computeHudBagDisplay, formatHudZoneBadge } from '../src/ui/hud/updateHud.ts';
import { ensureLeftLotFishing } from '../src/game/sideZone/fishingRules.ts';
import { PHONE_APP_TIPS } from '../src/ui/phone/homeTab.ts';
import { AudioCore } from '../src/audio/core.ts';
import { AmbiencePlayer } from '../src/audio/ambience.ts';
import { SoundEffects } from '../src/audio/effects.ts';
import { sfx } from '../src/audio/index.ts';
import {
  closeLeftLotFishingOverlay,
  isLeftLotFishingOverlayOpen,
} from '../src/ui/modals/leftLotFishingModal.ts';

const readRepo = (rel: string) => fs.readFileSync(new URL(`../${rel}`, import.meta.url).pathname, 'utf8');

test('HUD badge zona aktif & pill Tas (ok / warn >=80% / full 100%)', () => {
  assert.equal(formatHudZoneBadge('kos'), '📍 KosKita');
  assert.equal(formatHudZoneBadge('left_lot'), '🌿 Kebun & Danau');
  assert.equal(formatHudZoneBadge('market'), '🏪 Pasar RT 04');

  const st = createInitialState('normal');
  const empty = computeHudBagDisplay(st);
  assert.equal(empty.text, '0/10');
  assert.equal(empty.visualState, 'ok');

  const fish = ensureLeftLotFishing(st);
  fish.fishStock = { lele: 8 };
  const warn = computeHudBagDisplay(st);
  assert.equal(warn.text, '8/10');
  assert.equal(warn.visualState, 'warn');

  fish.fishStock = { lele: 8, nila: 2 };
  const full = computeHudBagDisplay(st);
  assert.equal(full.text, '10/10');
  assert.equal(full.visualState, 'full');
});

test('computeHudAlerts melacak mesin Laundry selesai & pelanggan antre', () => {
  const st = createInitialState('normal');
  assert.ok(st.laundry);
  st.laundry.machines[0].status = 'done';
  st.laundry.customers.push({
    id: 'cust-1',
    name: 'Mbak Sari',
    clothesCount: 3,
    status: 'waiting_dropoff',
    shirtColor: 0x3b82f6,
    pantsColor: 0x1e293b,
    skinColor: 0xf1c27d,
    hairColor: 0x1f2937,
    isFemale: true,
    hasHijab: false,
  });

  const alerts = computeHudAlerts(st);
  assert.equal(alerts.laundryDoneCount, 1);
  assert.equal(alerts.laundryWaitingCount, 1);
  assert.ok(alerts.key.includes('|L1:1'));

  st.laundry.machines[0].status = 'idle';
  st.laundry.customers = [];
  const cleared = computeHudAlerts(st);
  assert.equal(cleared.laundryDoneCount, 0);
  assert.equal(cleared.laundryWaitingCount, 0);
  assert.notEqual(cleared.key, alerts.key);
});

test('index.html, style.css, modal Tas/Kotak Kirim, & tips HP memuat fitur UX mobile baru', () => {
  const html = readRepo('index.html');
  const css = readRepo('src/style.css');
  const bagModal = readRepo('src/ui/modals/leftLotBagModal.ts');
  const shipModal = readRepo('src/ui/modals/leftLotShippingBinModal.ts');

  assert.ok(!html.includes('id="btn-hud-bag"'));
  assert.ok(!html.includes('id="hud-bag-val"'));
  assert.ok(html.includes('id="hud-zone-badge"'));

  assert.ok(css.includes('.hud-zone-pill'));
  assert.ok(!css.includes('.dock-bag-btn[data-bag-state="warn"]'));
  assert.ok(!css.includes('.dock-bag-btn[data-bag-state="full"]'));
  assert.ok(css.includes('.hud-alert-pill.laundry'));
  assert.ok(css.includes('.modal-sticky-footer'));
  assert.ok(css.includes('min-height: 42px;'));
  assert.ok(css.includes('min-height: 40px;'));
  assert.ok(css.includes('[data-mkt-ext-paint]'));
  assert.ok(css.includes('[data-mkt-yard-decor]'));
  assert.ok(css.includes('[data-mkt-adopt-pet]'));

  assert.ok(bagModal.includes('Pasar RT 04'));
  assert.ok(!bagModal.includes('tersedia di Toko Online'));
  assert.ok(bagModal.includes('modal-sticky-footer'));
  assert.ok(shipModal.includes('modal-sticky-footer'));

  assert.ok(!PHONE_APP_TIPS.wa.desc.toLowerCase().includes('warung'));
});

test('Audio SFX baru (playHarvestPop, playLaundryDone) & ambience per zona aman di headless', () => {
  const core = new AudioCore();
  const fx = new SoundEffects(core);
  const amb = new AmbiencePlayer(core, () => {});

  assert.doesNotThrow(() => {
    fx.playHarvestPop();
    fx.playLaundryDone();
    sfx.playHarvestPop();
    sfx.playLaundryDone();
    amb.update(0.2, 10, 'sunny', false, false, 'grass', 1, 1, 'kos');
    amb.update(0.2, 17, 'sunny', false, false, 'grass', 1, 1, 'left_lot');
    amb.update(0.2, 11, 'sunny', false, false, 'tile', 1, 1, 'market');
    sfx.updateAmbience(0.2, 11, 'sunny', false, false, 'tile', 1, 1, 'market');
  });

  assert.equal(isLeftLotFishingOverlayOpen(), false);
  assert.doesNotThrow(() => closeLeftLotFishingOverlay());
});
