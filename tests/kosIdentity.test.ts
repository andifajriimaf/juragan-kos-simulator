import test from 'node:test';
import assert from 'node:assert/strict';
import { generateProspectiveTenant } from '../src/data/data.ts';
import { createInitialState, migrateSave } from '../src/game/save/saveState.ts';
import { getProspectiveArrivalRateMultiplier } from '../src/game/core/gameClockTick.ts';
import { identityPlan, premiumRentBonus, refreshIdentity } from '../src/game/core/kosIdentity.ts';
import { computeTenantLoyalty, recordTenantDecision } from '../src/game/tenant/tenantLoyalty.ts';
import { ensureLeftLotGarden, harvestGardenPlot } from '../src/game/sideZone/gardenRules.ts';
import { identityCard } from '../src/ui/phone/kosIdentityCard.ts';

function campus() {
  const st = createInitialState();
  st.day = 6;
  st.rooms[0].tenant = { ...generateProspectiveTenant(false), archetype: 'mahasiswa', satisfaction: 80, name: 'Ayu', daysStayed: 4 };
  Object.assign(st.rooms[0].furniture, { kasur: true, meja: true });
  st.rooms[1].furniture.kasur = true;
  return st;
}

test('Kos awal tetap netral, spesialisasi lama atau asing tidak tersisip dari save', () => {
  const st = createInitialState();
  assert.equal(identityPlan(st).next, undefined);
  const loaded = migrateSave(JSON.stringify({ ...st, kosFocus: 'constructor', kosIdentity: 'premium', kosIdentityDay: 0 }));
  assert.ok(loaded);
  assert.equal(loaded.kosFocus, undefined);
  assert.equal(loaded.kosIdentity, undefined);
  assert.match(identityCard(loaded), /Otomatis/);
});

test('Mahasiswa mempercepat kedatangan tanpa menghilangkan dampak promo dan ulasan', () => {
  const st = campus();
  assert.match(refreshIdentity(st) ?? '', /Mahasiswa/);
  const args = { day: st.day, promoDiscountActive: true, badReviewPenaltyUntilDay: st.day };
  assert.equal(getProspectiveArrivalRateMultiplier({ ...args, identity: st.kosIdentity }), 1.15 * 2 * 0.45);
  st.rooms[0].furnitureCondition = { meja: 10 };
  assert.equal(identityPlan(st).next, undefined);
  assert.equal(refreshIdentity(st), undefined);
  assert.equal(st.kosIdentity, 'mahasiswa');
  st.day++;
  refreshIdentity(st);
  assert.equal(st.kosIdentity, undefined);
});

test('Satu bonus per hari, preferensi tersimpan dan kembali otomatis jika belum memenuhi syarat', () => {
  const st = campus();
  st.rooms[0].furniture.tanaman = true;
  const g = ensureLeftLotGarden(st);
  Object.assign(g.plots[0], { unlocked: true, crop: 'tomat', growthDays: 3 });
  refreshIdentity(st);
  st.kosFocus = 'asri';
  const saved = migrateSave(JSON.stringify(st));
  assert.ok(saved);
  assert.equal(saved.kosIdentity, 'mahasiswa');
  assert.equal(identityPlan(saved).next, 'asri');
  saved.day++;
  refreshIdentity(saved);
  assert.equal(saved.kosIdentity, 'asri');
  assert.equal(harvestGardenPlot(saved, 0, 'bag', () => 0.08).isGold, true);
  assert.equal(saved.kosIdentity, 'asri');
  saved.day++;
  refreshIdentity(saved);
  assert.equal(saved.kosIdentity, 'mahasiswa');
  assert.equal(saved.kosFocus, 'asri');
});

test('Premium hanya menambah penawaran VIP yang cocok tanpa mengubah kontrak lama', () => {
  const st = campus();
  const room = st.rooms[1];
  Object.assign(room.furniture, { kasur_mewah: true, meja_bagus: true, ac: true, wastafel: true, shower: true });
  st.rating = 4;
  st.kosFocus = 'premium';
  const previous = st.rooms[0].tenant?.agreedRent;
  refreshIdentity(st);
  assert.equal(st.kosIdentity, 'premium');
  assert.equal(premiumRentBonus(st, room, 3, 3, 500000, 599000), 25000);
  assert.equal(premiumRentBonus(st, room, 3, 3, 500000, 511000), 10000);
  assert.equal(premiumRentBonus(st, room, 3, 3, 500000, 499000), 0);
  assert.equal(premiumRentBonus(st, room, 3, 2, 500000, 600000), 0);
  assert.equal(premiumRentBonus(st, st.rooms[0], 3, 3, 500000, 600000), 0);
  assert.equal(st.rooms[0].tenant?.agreedRent, previous);
});

test('Kekeluargaan mengikuti penghuni yang dibantu dan bonus loyalitas tidak menumpuk', () => {
  const st = campus();
  const room = st.rooms[0];
  const t = room.tenant;
  assert.ok(t);
  st.rooms[1].tenant = { ...generateProspectiveTenant(false), name: 'Bagas', satisfaction: 80 };
  st.kosFocus = 'keluarga';
  assert.notEqual(identityPlan(st).next, 'keluarga');
  recordTenantDecision(st, room.id, t, 'kasih_tempo');
  const before = computeTenantLoyalty(st, room.id, t);
  refreshIdentity(st);
  assert.equal(st.kosIdentity, 'keluarga');
  for (let i = 0; i < 3; i++) assert.equal(computeTenantLoyalty(st, room.id, t), before + 5);
  room.tenant = null;
  assert.notEqual(identityPlan(st).next, 'keluarga');
});
