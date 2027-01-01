import test from 'node:test';
import assert from 'node:assert/strict';
import type { LaundryState } from '../src/types.ts';
import {
  STAIN_BOTTLES,
  createIronZones,
  createStainSpots,
  getLaundryStepGuide,
  ironZonesAtPoint,
  pickStainCase,
  scrubStainAtPoint,
} from '../src/ui/modals/laundryMinigames.ts';

function makeLaundryState(overrides: Partial<LaundryState> = {}): LaundryState {
  return {
    customers: [],
    machines: [],
    held: null,
    todayCustomersServed: 0,
    todayClothesWashed: 0,
    todayRevenue: 0,
    totalRevenue: 0,
    ...overrides,
  };
}

test('scrubStainAtPoint menolak botol salah dan membersihkan noda dengan botol tepat', () => {
  assert.equal(STAIN_BOTTLES.length, 4);
  const stainCase = pickStainCase(() => 0); // ketchup -> water
  const spots = createStainSpots(() => 0.5);
  const first = spots[0];

  const wrong = scrubStainAtPoint(first.xPct, first.yPct, spots, 'ink', stainCase.bottleId);
  assert.equal(wrong.wrongBottle, true);
  assert.equal(wrong.hit.length, 0);
  assert.equal(first.cleaned, false);

  const right = scrubStainAtPoint(first.xPct, first.yPct, spots, stainCase.bottleId, stainCase.bottleId);
  assert.equal(right.wrongBottle, false);
  assert.ok(right.hit.length >= 1);
  assert.equal(first.cleaned, true);
});

test('ironZonesAtPoint melicinkan zona kusut di kemeja tanpa menghitung ulang', () => {
  const zones = createIronZones();
  assert.equal(zones.length, 6);
  const first = zones[0];

  const hit1 = ironZonesAtPoint(first.xPct, first.yPct, zones);
  assert.equal(hit1.length, 1);
  assert.equal(first.ironed, true);

  const hit2 = ironZonesAtPoint(first.xPct, first.yPct, zones);
  assert.equal(hit2.length, 0);
});

test('getLaundryStepGuide menampilkan urutan langkah Noda -> Mesin -> Setrika -> Konter', () => {
  const step1 = getLaundryStepGuide(
    makeLaundryState({
      held: { customerId: 'c1', customerName: 'Rina', clothesCount: 3, clean: false, stainCleaned: false },
    })
  );
  assert.match(step1, /Papan Cek Noda/i);

  const step2 = getLaundryStepGuide(
    makeLaundryState({
      held: { customerId: 'c1', customerName: 'Rina', clothesCount: 3, clean: false, stainCleaned: true },
    })
  );
  assert.match(step2, /Mesin Cuci/i);

  const step3 = getLaundryStepGuide(
    makeLaundryState({
      held: { customerId: 'c1', customerName: 'Rina', clothesCount: 3, clean: true, ironed: false },
    })
  );
  assert.match(step3, /Setrika Uap/i);

  const step4 = getLaundryStepGuide(
    makeLaundryState({
      held: { customerId: 'c1', customerName: 'Rina', clothesCount: 3, clean: true, ironed: true },
    })
  );
  assert.match(step4, /meja konter/i);
});

test('Toko tutup masih memandu order aktif, melewati mesin rusak dan menunjukkan nomor mesin', () => {
  const l = makeLaundryState({ acceptingOrders: false });
  const base = { customerId: null, customerName: '', progress: 0, clothesCount: 0 };
  l.machines.push({ ...base, status: 'idle', condition: 0 }, { ...base, status: 'idle' });
  assert.equal(getLaundryStepGuide(l), 'Laundry tutup');
  l.held = { customerId: '1', customerName: 'Tika', clothesCount: 2, clean: false, stainCleaned: true };
  assert.match(getLaundryStepGuide(l), /Mesin Cuci 2/);
  l.held = null;
  l.machines[1].status = 'done';
  assert.match(getLaundryStepGuide(l), /Ambil cucian · Mesin 2/);
});
