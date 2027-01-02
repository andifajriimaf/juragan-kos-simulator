import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  getMarketSellerBuyLabel,
  getMarketSellerBuySublabel,
  getMarketSellerGreeting,
} from '../src/game/sideZone/marketSellerTalk.ts';
import { MARKET_DAILY_PROMO_POOL, getDailyMarketPromo } from '../src/game/sideZone/marketRules.ts';
import { defaultNpcModel } from '../src/world/tenantModels.ts';
import { applyNpcModelToPortrait, resolveDialoguePortrait } from '../src/ui/dialogue/rpgDialogueLauncher.ts';
import type { QuaterniusCharOptions } from '../src/world/QuaterniusCharacterLoader.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { performStreetNpcInteraction, type PlantsPetsAndNpcsHost } from '../src/ui/interactions/plantsPetsAndNpcs.ts';
import type { DialogueOpenConfig } from '../src/ui/dialogue/NpcDialogueUI.ts';
import type { MarketShopId } from '../src/types.ts';

const villagers = readFileSync(resolve('src/world/sideZone/marketVillagers.ts'), 'utf8');
const marketScene = readFileSync(resolve('src/world/sideZone/marketScene.ts'), 'utf8');
const interactions = readFileSync(resolve('src/ui/interactions/plantsPetsAndNpcs.ts'), 'utf8');

const ALL_SHOPS: readonly MarketShopId[] = [
  'seed',
  'fishing',
  'furniture',
  'electronics',
  'sanitation',
  'decor_material',
  'pet',
];

test('setiap toko Pasar RT 04 punya satu penjual berdiri (diam) di depannya', () => {
  for (const shop of ALL_SHOPS) {
    assert.match(villagers, new RegExp(`marketShop: '${shop}'`), `toko ${shop} harus punya penjual`);
  }
  // 7 penjual menjaga toko + 4 warga belanja yang tetap mondar-mandir di trotoar.
  const specs = villagers.match(/id: 'market_villager_/g) ?? [];
  assert.equal(specs.length, 11);
  assert.match(villagers, /speed: 0,/);
  assert.match(villagers, /kind: 'street_npc'/);
});

test('jual beli lewat obrolan penjual: dialog punya tombol beli yang membuka dagangan ruko', () => {
  for (const shop of ALL_SHOPS) {
    assert.ok(getMarketSellerGreeting(shop).length > 20);
    assert.ok(getMarketSellerBuyLabel(shop).length > 5);
    assert.ok(getMarketSellerBuySublabel(shop, 1).length > 10);
  }
  // Ruko yang sedang Promo Harian menyebut diskon 15% di sub-label tombol beli.
  const promoDay = 1;
  const promo = getDailyMarketPromo(promoDay).category;
  assert.equal(MARKET_DAILY_PROMO_POOL.length, ALL_SHOPS.length);
  assert.match(getMarketSellerBuySublabel(promo, promoDay), /Promo -15%/);

  // NPC penjual membawa marketShop & dialognya memanggil openMarketShop.
  assert.match(interactions, /target\.marketShop/);
  assert.match(interactions, /host\.openMarketShop\(/);

  // Tombol "Belanja di toko" (trigger beli langsung di depan bangunan) sudah diganti obrolan penjual.
  for (const shop of ALL_SHOPS) {
    assert.doesNotMatch(marketScene, new RegExp(`kind: 'market_${shop}_shop'`));
  }
});

function talkToNpc(marketShop?: MarketShopId) {
  const state = createInitialState();
  state.upgrades.lahan_baru = true;
  const dialogs: DialogueOpenConfig[] = [];
  const events: string[] = [];
  const host: Partial<PlantsPetsAndNpcsHost> = {
    currentState: () => state,
    setTalkingStreetNpc: () => {},
    portraitForStreetNpc: () => undefined,
    hasGreetedStreetNpc: () => false,
    markGreetedStreetNpc: () => {},
    save: () => {},
    ensureDailyChores: () => ({
      day: state.day, sweptMorning: false, wateredAfternoon: false,
      codDelivered: false, coffeeSoldCount: 0, galonRefilled: false,
    }),
    openRpgDialogue: (cfg) => dialogs.push(cfg),
    openMarketShop: (shop) => events.push(shop),
    closeModal: () => events.push('close'),
  };
  performStreetNpcInteraction(host as PlantsPetsAndNpcsHost, {
    id: 'market_villager_1', kind: 'street_npc', label: 'Ngobrol', npcName: 'Bu Tarmi', marketShop,
  });
  assert.equal(dialogs.length, 1);
  return { dialog: dialogs[0], events, state };
}

test('pedagang hanya menawarkan dagangan tokonya dan pilihan pamit', () => {
  for (const shop of ALL_SHOPS) {
    const { dialog, events, state } = talkToNpc(shop);
    assert.equal(dialog.choices.length, 2, shop);
    const [buy, leave] = dialog.choices;
    assert.equal(buy.label, getMarketSellerBuyLabel(shop));
    assert.equal(buy.sublabel, getMarketSellerBuySublabel(shop, state.day));
    assert.match(leave.label, /pamit/i);
    assert.deepEqual(events, []);
    buy.onSelect();
    assert.deepEqual(events, [shop]);
    leave.onSelect();
    assert.deepEqual(events, [shop, 'close']);
    assert.equal(state.story?.passersbyGreetedCount ?? 0, 0);
  }
});

test('warga pasar yang berjalan tetap bisa dibantu dan diajak promosi kos', () => {
  const { dialog, state } = talkToNpc();
  assert.ok(dialog.choices.some(({ label }) => label.startsWith('Bantu ')));
  assert.ok(dialog.choices.some(({ label }) => label.startsWith('Promosikan ')));
  assert.equal(state.story?.passersbyGreetedCount, 1);
});

test('potret dialog penjual Pasar RT 04 mengikuti model 3D NPC yang berdiri di depannya', () => {
  // NPC pasar membawa model V4-nya sendiri di data interaksi...
  assert.match(villagers, /npcModel: release\s*\? \{ glb: marketV4NpcUrl\(spec\.asset\), height: spec\.height, gender: spec\.gender \}/);
  // ...dan dialog penjual memakai model itu, bukan model acak hasil tebakan nama.
  assert.match(interactions, /applyNpcModelToPortrait\(host\.portraitForStreetNpc\(npcName\), target\.npcModel\)/);

  const base: QuaterniusCharOptions = {
    gender: 'male',
    outfitStyle: 'shirt',
    skinColor: 0xe6b89c,
    hairColor: 0x1c1917,
    shirtColor: 0x0ea5e9,
    pantsColor: 0x334155,
    customGlbUrl: './models/smooth/gamer.glb',
    customGlbHeight: 1.68,
  };
  const seller = applyNpcModelToPortrait(base, {
    glb: './models/market-v4/tarmi.glb',
    height: 1.57,
    gender: 'female',
  });
  assert.equal(seller?.gender, 'female');
  assert.equal(seller?.outfitStyle, 'polo');
  assert.equal(seller?.customGlbUrl, './models/market-v4/tarmi.glb');
  assert.equal(seller?.customGlbHeight, 1.57);

  // Warga lain tanpa model NPC tetap memakai potret lamanya.
  assert.equal(applyNpcModelToPortrait(base, undefined), base);

  // A failed world spawn must also select the fallback for the portrait.
  assert.match(villagers, /: defaultNpcModel\(spec.gender\)/);
  const fallback = applyNpcModelToPortrait(base, defaultNpcModel('female'))!;
  const player = { name: 'Bu Tarmi', gender: 'male' as const, useIbuKosModel: false };
  assert.equal(resolveDialoguePortrait('Bu Tarmi', 'Pedagang', fallback, player).customGlbUrl,
    './models/smooth/karyawati.glb');
  const dialogueUi = readFileSync(resolve('src/ui/dialogue/NpcDialogueUI.ts'), 'utf8');
  assert.doesNotMatch(dialogueUi, /createAsync\(\{ \.\.\.opts, customGlbUrl: undefined/);
});
