import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, createRoom } from '../src/game/save/saveState.ts';
import { getQuickActions } from '../src/game/core/quickActions.ts';
import { getActionRecommendations } from '../src/game/core/actionRecommendations.ts';
import { pinTarget, togglePin } from '../src/game/core/questAgenda.ts';
import { planBulkStockInstall } from '../src/game/economy/roomBatchManager.ts';
import { renderRoomBatchCard } from '../src/ui/phone/roomBatchCard.ts';
import { parseFavoriteTasks } from '../src/ui/phone/favoriteTasks.ts';
import { furniturePurchasePreview, upgradePurchasePreview, renderPurchasePreview } from '../src/ui/phone/purchasePreview.ts';
import { renderActionRecommendationsCard } from '../src/ui/phone/actionRecommendationsCard.ts';
import type { TenantData } from '../src/types.ts';

test('8.07: paket aktif mendapat prioritas dan tidak muncul lagi setelah WA', () => {
  const st = createInitialState();
  st.ojolOrder = { active:true, roomIndex:0, tenantName:'A', itemLabel:'Paket', pickedUp:false, orderType:'package' };
  assert.equal(getQuickActions(st)[0].id, 'package');
  st.ojolOrder.pickedUp = true;
  st.ojolOrder.placedAtDoor = true;
  assert.equal(getQuickActions(st)[0].label, 'Kabari WA');
  st.ojolOrder.notifiedViaWa = true;
  assert.equal(getQuickActions(st).some(a => a.id === 'package'), false);
});
test('8.08: favorit tervalidasi, deduplikasi dan mengurutkan aksi yang tersedia', () => {
  assert.deepEqual(parseFavoriteTasks('["coffee","sweep","sweep","x","water"]'), ['sweep','water']);
  assert.deepEqual(parseFavoriteTasks('{bad'), []);
  const st = createInitialState();
  st.timeOfDay = 9;
  st.rooms[0].tenant = {name:'A', satisfaction:80, rentStatus:'paid', nextBillDay:st.day + 10} as TenantData;
  st.rooms[1].tenant = {name:'B', satisfaction:40, rentStatus:'paid', nextBillDay:st.day + 10} as TenantData;
  const actions = getQuickActions(st, ['sweep', 'water']);
  assert.equal(actions[0].id, 'sweep');
  assert.ok(actions.every(action => !/kopi/i.test(action.label)));
  assert.equal(actions.some(a => a.id === 'water'), false);
});
test('8.09: tagih yang paling lama nunggak; rekomendasi menuju aplikasi terkait', () => {
  const st = createInitialState();
  st.day = 12;
  st.rooms[0].tenant = { name:'Baru', rentStatus:'late', nextBillDay:11, agreedRent:100000 } as TenantData;
  st.rooms[1].tenant = { name:'Lama', rentStatus:'late', nextBillDay:2, agreedRent:100000 } as TenantData;
  const actions = getActionRecommendations(st, 6);
  assert.equal(actions[0].roomId, st.rooms[1].id);
  assert.match(renderActionRecommendationsCard(st), /data-rec-app="billing" data-rec-room="102"/);
});
test('8.10: siram punya penunjuk meski tidak ada sampah; kamar B tetap benar', () => {
  const st = createInitialState();
  st.timeOfDay = 15;
  st.trashSpots = [];
  togglePin(st, 'water');
  assert.equal(pinTarget(st)?.label, 'Pot sudut pagar');
  const room = createRoom(301, 1, 'B', true, false);
  room.tenant = {name:'B', satisfaction:50} as TenantData;
  st.rooms.push(room);
  st.ojolOrder = { active:true, roomIndex:st.rooms.length-1, tenantName:'B', itemLabel:'Buku', pickedUp:true, orderType:'package' };
  togglePin(st, 'package');
  assert.equal(pinTarget(st)?.x, 10.5);
});
test('8.11: preview mahal menghitung ongkir dan sisa saldo tanpa mutasi', () => {
  const st = createInitialState();
  st.money = 1_000_000;
  const preview = furniturePurchasePreview(st, 1, 'meja_bagus');
  assert.ok(preview);
  assert.equal(preview.cost, 632500);
  assert.equal(st.money, 1_000_000);
  assert.match(renderPurchasePreview(preview), /Saldo setelah/);
  assert.equal(furniturePurchasePreview(st, 1, 'kasur')?.delivery?.mode, 'regular');
  assert.equal(upgradePurchasePreview(st, 'talang_air')?.cost, 520000);
});
test('8.12: stok dasar tidak terbuang pada kamar yang telah memiliki upgrade', () => {
  const st = createInitialState();
  st.rooms[1].furniture.kasur_mewah = true;
  st.inventory.kasur = 1;
  const plan = planBulkStockInstall(st);
  assert.equal(plan.steps[0]?.roomId, 103);
  assert.match(renderRoomBatchCard(st), /Rencana pasang 1 stok di 1 kamar/);
});
