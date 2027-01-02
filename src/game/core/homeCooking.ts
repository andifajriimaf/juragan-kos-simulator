import type { GameState } from '../../types.ts';
import type { Layout } from './ownerDecor.ts';
import { readOwnerLife, restAtHome, roomStats } from './ownerLife.ts';
import { recovery } from './ownerActivities.ts';
import { homeRecipes, favoriteRecipe } from './homeRecipes.ts';
import { getCalendarDateNumber, getTenantBirthdayDate, recordBirthdayMemory } from '../../story/socialLifeEvents.ts';
import { addNpcAffinity, getNpcAffinity, getTenantAffinityKey } from '../../story/friendship.ts';
export { favoriteRecipe };

export const BIRTHDAY_AFFINITY = 5;
import { FISHING_CATCHES, getFishBagStock } from '../sideZone/fishingRules.ts';
import { GARDEN_CROPS, getGardenHarvestBagStock } from '../sideZone/gardenRules.ts';
import { applySatisfactionChange } from '../tenant/tenantRules.ts';

export function kitchenMenu(st: GameState, layout: Layout) {
  const life = st.ownerLife ?? readOwnerLife();
  const base = (recovery.cook ?? 0) + roomStats(layout, life.look, st.ownerFurniture).bonus;
  const fish = getFishBagStock(st);
  const crops = getGardenHarvestBagStock(st);
  const served = life.lastUse.cook === st.day;
  const guests = st.rooms.filter(r => r.tenant && (r.tenant.satisfaction ?? 74) < 100).length;
  const today = getCalendarDateNumber(st.day);
  const residents = st.rooms.flatMap(({ id, tenant }, index) => tenant ? [{
    room: id, index, name: tenant.name, tenantId: tenant.id, dish: favoriteRecipe(tenant).id,
    birthday: getTenantBirthdayDate(tenant) === today,
  }] : []);
  return homeRecipes.map(recipe => {
    const cooked = !!st.cookedRecipes?.includes(recipe.id);
    const hint = !cooked && recipe.unlock && !recipe.unlock.ready(st) ? recipe.unlock.hint : '';
    const ingredients = [];
    if (recipe.crop) {
      ingredients.push({ name: GARDEN_CROPS[recipe.crop].name, count: crops[recipe.crop], source: 'Kebun' });
    }
    if (recipe.fish) {
      const trophy = st.leftLotFishing?.trophyFishStock?.[recipe.fish] ?? 0;
      const count = Number.isSafeInteger(trophy) && trophy >= 0 ? Math.max(0, fish[recipe.fish] - trophy) : 0;
      ingredients.push({ name: FISHING_CATCHES[recipe.fish].shortName, count, source: 'Danau' });
    }
    const ready = !hint && ingredients.every(i => i.count >= 1);
    const energy = Math.max(0, Math.min(100 - (st.energy ?? 100), base + recipe.extra));
    const happiness = recipe.fish ? 4 : recipe.crop ? 3 : 1;
    const fans = residents.filter(r => r.dish === recipe.id);
    const favorites = fans.map(r => r.room);
    const birthdays = fans.filter(r => r.birthday);
    return { recipe, favorites, birthdays, ingredients, cooked, hint, ready, served, energy, happiness, guests };
  });
}

// Recheck the live bag and the daily limit before using either ingredient.
export function cookAtHome(st: GameState, layout: Layout, day: number, id: string, mode: 'eat' | 'share' | 'celebrate') {
  if (day !== st.day || (mode !== 'eat' && mode !== 'share' && mode !== 'celebrate')) return;
  const item = kitchenMenu(st, layout).find(i => i.recipe.id === id);
  if (!item?.ready || item.served || (mode === 'eat' ? !item.energy : mode === 'celebrate' ? !item.birthdays.length : !item.guests)) return;
  const { recipe, happiness } = item;
  const crops = st.leftLotGarden?.harvestStock;
  const fish = st.leftLotFishing?.fishStock;
  const cropQty = recipe.crop && crops?.[recipe.crop];
  const fishQty = recipe.fish && fish?.[recipe.fish];
  if (recipe.crop && (!cropQty || !Number.isSafeInteger(cropQty))) return;
  if (recipe.fish && (!fishQty || !Number.isSafeInteger(fishQty))) return;

  if (mode === 'eat') {
    if (!restAtHome(st, 'cook', layout, recipe.extra)) return;
  } else {
    (st.ownerLife ??= readOwnerLife()).lastUse.cook = day;
    for (const { tenant } of st.rooms) {
      if (!tenant) continue;
      const loved = favoriteRecipe(tenant).id === id;
      if (loved) tenant.lastFavoriteMealDay = day;
      const change = applySatisfactionChange(tenant.satisfaction, happiness + (loved ? 2 : 0));
      tenant.satisfaction = change.satisfaction;
      tenant.lastSatisfactionDelta = (tenant.lastSatisfactionDelta ?? 0) + change.applied;
    }
  }
  if (recipe.crop && crops && cropQty) crops[recipe.crop] = cropQty - 1;
  if (recipe.fish && fish && fishQty) fish[recipe.fish] = fishQty - 1;
  if (!item.cooked) (st.cookedRecipes ??= []).push(recipe.id);
  const celebrated = mode === 'celebrate' ? item.birthdays.map(({ index, room, name }) => {
    const tenant = st.rooms[index].tenant!;
    const key = getTenantAffinityKey(name, room, day - (tenant.daysStayed ?? 0));
    const before = getNpcAffinity(st, key);
    const gained = addNpcAffinity(st, key, BIRTHDAY_AFFINITY) - before;
    const newMemory = recordBirthdayMemory(st, key, name);
    return { index, name, gained, newMemory };
  }) : [];
  const sharedHarvest = mode !== 'eat' && !!(recipe.crop || recipe.fish);
  if (sharedHarvest) {
    for (const { tenant } of st.rooms) if (tenant) tenant.sharedHarvestDay = day;
  }
  return { ...item, sharedHarvest, celebrated };
}
