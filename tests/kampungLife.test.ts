import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { generateProspectiveTenant } from '../src/data/data.ts';
import { compareWeeklyProgress } from '../src/game/core/weeklyReport.ts';
import { cookAtHome } from '../src/game/core/homeCooking.ts';
import { computeTenantLoyalty } from '../src/game/tenant/tenantLoyalty.ts';
import { roomLitterChance, yardLitterChance, renovationLine } from '../src/game/tenant/yardLife.ts';
import { YardGreetings } from '../src/game/tenant/yardGreeting.ts';
import { nearbyCompanion, type TenantRoamRoomVisual } from '../src/world/tenantRoamController.ts';
import { applyRoomUpgradeRentAdjustment } from '../src/game/economy/rentUpgrade.ts';
import { ensureLeftLotGarden } from '../src/game/sideZone/gardenRules.ts';
import { getDailyHotItem } from '../src/game/sideZone/shippingBinRules.ts';
import { ensureStoryProgress } from '../src/story/story.ts';
import { startSomad, somadView, closeSomadDay } from '../src/story/somad.ts';
import { createNotificationCenter, pushNotification } from '../src/ui/notifications/notificationCenter.ts';

function home() {
  const st = createInitialState();
  st.day = 8;
  st.timeOfDay = 9;
  const tenant = generateProspectiveTenant(false);
  tenant.satisfaction = 60;
  tenant.activity = 'chatting_yard';
  tenant.complaint = undefined;
  st.rooms[0].tenant = tenant;
  return { st, tenant };
}

test('Sampah mengikuti sifat, titipan makanan dan hujan', () => {
  const { st, tenant } = home();
  st.weather = 'sunny';
  tenant.messiness = 0.5;
  tenant.trait = 'rapi';
  const tidy = roomLitterChance(tenant);
  tenant.trait = 'jorok';
  assert.ok(roomLitterChance(tenant) > tidy);
  const before = yardLitterChance(st);
  tenant.lastBuDewiDay = st.day - 1;
  assert.ok(yardLitterChance(st) > before);
  st.weather = 'rain';
  assert.ok(yardLitterChance(st) < before);
});

test('Percakapan halaman perlu dua penghuni dekat, terlihat, dan di lantai sama', () => {
  const rig = (x: number, visible = true, y = 0) => ({
    tenantRoam: {mode: 'hangout'}, tenantRig: {group: {visible, position: new Vector3(x,y,0)}},
  }) as unknown as TenantRoamRoomVisual;
  const rooms = [rig(0), rig(1,false), rig(1,true,3), rig(4)];
  assert.equal(nearbyCompanion(rooms, 0), -1);
  rooms.push(rig(1.4));
  assert.equal(nearbyCompanion(rooms, 0), 4);
  const { st, tenant } = home();
  st.rooms[1].tenant = {...tenant, name:'Sari'};
  const greet = new YardGreetings();
  assert.match(greet.take(st, 1, 0, false, 1)!, /Sari/);
  assert.equal(greet.take(st, 60, 1, false), undefined);
  st.day++;
  const first = greet.take(st, 120, 0, false);
  st.day++;
  assert.notEqual(greet.take(st, 180, 0, false), first);
});

test('Reaksi renovasi kedaluwarsa dan harus sesuai isi kamar', () => {
  const { st, tenant } = home();
  tenant.preferredFurniture = ['kipas'];
  st.rooms[0].furniture.kipas = true;
  applyRoomUpgradeRentAdjustment(st, 0, 'Kipas', {furnitureId:'kipas'});
  assert.match(renovationLine(st, 0)!, /suka/);
  st.rooms[0].furniture.kipas = false;
  assert.equal(renovationLine(st, 0), undefined);
  st.rooms[0].furniture.kipas = true;
  st.day += 2;
  assert.equal(renovationLine(st, 0), undefined);
});

test('Berbagi panen memberi loyalitas sementara sekali, tetap berlaku setelah reload', () => {
  const { st } = home();
  ensureLeftLotGarden(st).harvestStock = {jagung:2};
  assert.ok(cookAtHome(st, {}, st.day, 'bakwan', 'share')?.sharedHarvest);
  assert.equal(cookAtHome(st, {}, st.day, 'bakwan', 'share'), undefined);
  const loaded = migrateSave(JSON.stringify(st))!;
  const t = loaded.rooms[0].tenant!;
  const loyalty = () => computeTenantLoyalty(loaded, loaded.rooms[0].id, t);
  const withMeal = loyalty();
  loaded.day++;
  assert.equal(loyalty(), withMeal);
  loaded.day++;
  assert.equal(loyalty(), withMeal - 2);
});

test('Laporan membandingkan hari yang lengkap saja', () => {
  const { st } = home();
  st.day = 11;
  st.dailyReportHistory = [1,2,8,10,11].map(day => ({
    day, complaintsTotal:0, tasksDone:day > 7 ? 4 : 2, rating:day > 7 ? 4 : 3.75,
  }));
  assert.deepEqual(compareWeeklyProgress(st,8), {pairs:1,tasks:2,rating:0.25});
  assert.equal(compareWeeklyProgress(st,1), undefined);
});

test('Permintaan pengepul berganti urutan tanpa mengulang dua hari berturut-turut', () => {
  const list = Array.from({length:20}, (_,i) => getDailyHotItem(i+1).itemId);
  assert.notDeepEqual(list.slice(0,10), list.slice(10));
  assert.deepEqual(new Set(list.slice(0,10)), new Set(list.slice(10)));
  assert.ok(list.every((id,i) => list[i-1] !== id));
});

test('Somad setelah dua kemenangan menilai keluhan, hadiah dan aturan terkunci sejak mulai', () => {
  const {st, tenant} = home();
  st.trashSpots.forEach(t => t.active = false);
  ensureStoryProgress(st).somad = { wins:2, projects:0, nextDay:4 };
  assert.ok(startSomad(st,'duel'));
  tenant.complaint = { resolved:false } as NonNullable<typeof tenant.complaint>;
  assert.equal(somadView(st)?.ready, false);
  closeSomadDay(st);
  tenant.complaint = undefined;
  st.day++;
  assert.equal(closeSomadDay(st), undefined);
  st.day++;
  assert.equal(closeSomadDay(st)?.rating, 0.08);
  assert.equal(closeSomadDay(st), undefined);
});

test('Antrean info ringan dibatasi tanpa menghapus riwayat atau peringatan', () => {
  const c = createNotificationCenter();
  const urgent = pushNotification(c,'kritis','Gagal simpan',1);
  for (let i=0;i<9;i++) pushNotification(c,'info','Info nomor ' + i, i+2);
  assert.equal(c.queue.length,4);
  assert.equal(c.history.length,10);
  assert.equal(c.queue[0],urgent);
});
