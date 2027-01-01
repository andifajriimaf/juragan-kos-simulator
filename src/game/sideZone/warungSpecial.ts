import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import type { GameState } from '../../types.ts';
import { GARDEN_CROPS, getGardenHarvestBagStock } from './gardenRules.ts';
import { FISHING_CATCHES, getFishBagStock } from './fishingRules.ts';

const specials = [
  ['Lele kangkung tumis', 'lele', 'kangkung'],
  ['Nila sambal merah', 'nila', 'cabai'],
  ['Lele sambal tomat', 'lele', 'tomat'],
  ['Nila kangkung bakar', 'nila', 'kangkung'],
  ['Lele sambal rawit', 'lele', 'cabai'],
  ['Nila kuah tomat', 'nila', 'tomat'],
] as const;

export function warungSpecial(st: GameState, day = st.day) {
  const [name, fish, crop] = specials[(Math.max(1, Math.floor(day)) - 1) % specials.length];
  const fishSpec = FISHING_CATCHES[fish];
  const veg = GARDEN_CROPS[crop];
  const recipeBonus = st.story?.mbahDarmiRecipeUnlocked ? ECONOMY_CONFIG.sideBusiness.mbahDarmiRecipeBonusPerServe : 0;
  const price = Math.round((fishSpec.sellPrice + veg.sellPrice) * 1.2) + recipeBonus;
  const fishCount = getFishBagStock(st)[fish] - (st.leftLotFishing?.trophyFishStock?.[fish] ?? 0);
  const vegCount = getGardenHarvestBagStock(st)[crop];
  const done = st.warungSpecialDay === day;
  return { name, fish, crop, price, recipeBonus, done, fishCount, vegCount,
    ingredients: '1 ' + fishSpec.shortName + ' + 1 ' + veg.name,
    ready: !done && fishCount >= 1 && vegCount >= 1 };
}

// Recheck the live bag at handover. Keep trophy fish and golden vegetables for the player.
export function supplySpecial(st: GameState) {
  const menu = warungSpecial(st);
  const fish = st.leftLotFishing?.fishStock;
  const veg = st.leftLotGarden?.harvestStock;
  if (!menu.ready || !fish || !veg) return null;
  fish[menu.fish] = (fish[menu.fish] ?? 0) - 1;
  veg[menu.crop] = menu.vegCount - 1;
  st.warungSpecialDay = st.day;
  st.warungSpecialCount = (st.warungSpecialCount ?? 0) + 1;
  st.money += menu.price;
  st.totalEarned += menu.price;
  return menu;
}
