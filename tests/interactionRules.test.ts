import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { isInteractionSkipped, type InteractionProbe } from '../src/game/core/interactionRules.ts';
import type { InteractableInfo } from '../src/types.ts';

const at = (kind: InteractableInfo['kind'], extra: Partial<InteractableInfo> = {}): InteractableInfo => ({
  id: `test_${kind}`,
  kind,
  label: 'Tes',
  ...extra,
});

const probe = (overrides: Partial<InteractionProbe> = {}): InteractionProbe => ({
  player: { x: 0, y: 0, z: 0 },
  isSitting: false,
  carryingPlant: false,
  ojolReadyForPickup: true,
  ...overrides,
});

test('furniture_slot selalu diabaikan karena pemasangan lewat HP', () => {
  assert.equal(isInteractionSkipped(at('furniture_slot'), createInitialState('normal'), probe()), true);
});

test('lift hanya aktif setelah Lantai 2 & Lahan Blok B, dan hanya di lantai yang benar', () => {
  const st = createInitialState('normal');
  assert.equal(isInteractionSkipped(at('elevator', { id: 'elevator_f1' }), st, probe()), true);
  st.upgrades.lantai_2 = true;
  st.upgrades.lahan_baru = true;
  assert.equal(isInteractionSkipped(at('elevator', { id: 'elevator_f1' }), st, probe()), true);
  st.upgrades.lift = true;
  assert.equal(isInteractionSkipped(at('elevator', { id: 'elevator_f1' }), st, probe()), false);
  assert.equal(isInteractionSkipped(at('elevator', { id: 'elevator_f2' }), st, probe()), true);
  assert.equal(
    isInteractionSkipped(at('elevator', { id: 'elevator_f2' }), st, probe({ player: { x: 0, y: 3.3, z: 0 } })),
    false
  );
});

test('banner TERIMA KOS hanya muncul saat sudah ada penghuni dan belum terpasang', () => {
  const st = createInitialState('normal');
  assert.equal(isInteractionSkipped(at('banner_kos'), st, probe()), true);
  st.tenantsServed = 1;
  assert.equal(isInteractionSkipped(at('banner_kos'), st, probe()), false);
  st.bannerInstalled = true;
  assert.equal(isInteractionSkipped(at('banner_kos'), st, probe()), true);
});

test('bangku taman & lahan seberang mengikuti luas area yang sudah dibeli', () => {
  const st = createInitialState('normal');
  assert.equal(isInteractionSkipped(at('garden_bench'), st, probe({ player: { x: 15, y: 0, z: 0 } })), true);
  st.upgrades.lahan_baru = true;
  assert.equal(isInteractionSkipped(at('garden_bench'), st, probe({ player: { x: 15, y: 0, z: 0 } })), false);
  assert.equal(isInteractionSkipped(at('adjacent_lot_sale'), st, probe()), true);
});

test('saklar lampu hanya dari dalam kamar dan hanya kalau cukup dekat', () => {
  const st = createInitialState('normal');
  const lamp = at('lamp', { roomIndex: 0 });
  assert.equal(isInteractionSkipped(lamp, st, probe()), true); // masih di teras
  const inside = probe({ player: { x: 0, y: 0, z: -4.5 }, worldPos: { x: 0.2, y: 1.5, z: -5.9 } });
  assert.equal(isInteractionSkipped(lamp, st, inside), false);
  const tooFar = probe({ player: { x: 0, y: 0, z: -4.5 }, worldPos: { x: 3.5, y: 1.5, z: -5.9 } });
  assert.equal(isInteractionSkipped(lamp, st, tooFar), true);
});

test('warga trotoar tidak diajak ngobrol saat duduk, jauh, atau terhalang pagar', () => {
  const st = createInitialState('normal');
  const npc = at('street_npc');
  assert.equal(isInteractionSkipped(npc, st, probe({ isSitting: true })), true);
  assert.equal(isInteractionSkipped(npc, st, probe({ dist: 5 })), true);
  assert.equal(
    isInteractionSkipped(npc, st, probe({ player: { x: 0, y: 0, z: 5 }, worldPos: { x: 0, y: 0, z: 6.6 } })),
    true
  );
  assert.equal(isInteractionSkipped(npc, st, probe({ player: { x: 0, y: 0, z: 7 }, worldPos: { x: 0, y: 0, z: 6.6 } })), false);
});

test('objek luar tidak mencuri fokus saat Juragan di dalam kamar, kecuali pintu', () => {
  const st = createInitialState('normal');
  const inside = probe({ player: { x: 0, y: 0, z: -5 }, worldPos: { x: 0, y: 0, z: 0 } });
  assert.equal(isInteractionSkipped(at('trash'), st, inside), true);
  assert.equal(isInteractionSkipped(at('door'), st, inside), false);
});

test('ojol hanya bisa menerima paket saat benar-benar siap', () => {
  const st = createInitialState('normal');
  assert.equal(isInteractionSkipped(at('ojol_courier'), st, probe({ ojolReadyForPickup: false })), true);
  assert.equal(isInteractionSkipped(at('ojol_courier'), st, probe({ ojolReadyForPickup: true })), false);
});

test('tombol Mancing hanya muncul saat pemain sudah naik di atas dek jembatan dermaga', () => {
  const st = createInitialState('normal');
  const fishingSpot = at('left_lot_fishing_spot');
  // Di kebun / jauh dari danau -> skip
  assert.equal(isInteractionSkipped(fishingSpot, st, probe({ player: { x: 1.5, y: 0, z: -2.2 } })), true);
  // Masih di rumput pangkal ramp atau bagian atas ramp (belum menginjak dek) -> skip
  assert.equal(isInteractionSkipped(fishingSpot, st, probe({ player: { x: 4.1, y: 0.05, z: -2.2 } })), true);
  assert.equal(isInteractionSkipped(fishingSpot, st, probe({ player: { x: 4.7, y: 0.3, z: -2.2 } })), true);
  // Di samping pagar utara / selatan luar lebar dermaga -> skip
  assert.equal(isInteractionSkipped(fishingSpot, st, probe({ player: { x: 5.8, y: 0, z: -3.8 } })), true);
  assert.equal(isInteractionSkipped(fishingSpot, st, probe({ player: { x: 5.8, y: 0, z: -0.6 } })), true);
  // Sudah berdiri di atas dek jembatan dermaga -> aktif
  assert.equal(isInteractionSkipped(fishingSpot, st, probe({ player: { x: 5.2, y: 0.34, z: -2.2 } })), false);
  assert.equal(isInteractionSkipped(fishingSpot, st, probe({ player: { x: 6.5, y: 0.34, z: -2.0 } })), false);
});
