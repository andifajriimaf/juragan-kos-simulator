import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { FURNITURE_CATALOG } from '../src/data/data.ts';
import {
  DECOR_PLANT_PRICES,
  ONLINE_SHIPPING_FEE_RATE,
  buyFurnitureInMarket,
  buyPlantInMarket,
  computeOnlinePrice,
  deliverPendingOnlineOrdersMorning,
  ensurePendingOnlineOrders,
  getPendingOnlineOrderCount,
  orderFurnitureOnline,
  orderPlantOnline,
} from '../src/game/sideZone/marketRules.ts';
import { buildFastTravelSpots } from '../src/game/core/kosMap.ts';

describe('marketRules — Pasar RT 04 v2 (Belanja Hybrid & Ongkir +15%)', () => {
  it('beli langsung di ruko Pasar RT 04: harga normal tanpa ongkir & stok langsung masuk gudang', () => {
    const st = createInitialState();
    st.money = 1_500_000;
    const kasurSpec = FURNITURE_CATALOG.find((c) => c.id === 'kasur')!;
    const before = st.inventory.kasur ?? 0;

    const res = buyFurnitureInMarket(st, 'kasur', 2);
    assert.equal(res.ok, true);
    assert.equal(res.costPaid, kasurSpec.price * 2);
    assert.equal(st.money, 1_500_000 - kasurSpec.price * 2);
    assert.equal(st.inventory.kasur, before + 2);
    assert.equal(getPendingOnlineOrderCount(st), 0);
  });

  it('pesan lewat Toko Online HP: kena ongkir +15%, masuk pending, lalu tiba besok pagi ke stok gudang', () => {
    const st = createInitialState();
    st.money = 2_000_000;
    const mejaSpec = FURNITURE_CATALOG.find((c) => c.id === 'meja')!;
    const quote = computeOnlinePrice(mejaSpec.price);
    assert.equal(ONLINE_SHIPPING_FEE_RATE, 0.15);
    assert.ok(quote.shippingFee > 0);
    assert.equal(quote.totalPrice, quote.basePrice + quote.shippingFee);

    const beforeStock = st.inventory.meja ?? 0;
    const ord = orderFurnitureOnline(st, 'meja', 1);
    assert.equal(ord.ok, true);
    assert.equal(ord.totalPrice, quote.totalPrice);
    assert.equal(st.money, 2_000_000 - quote.totalPrice);
    // Belum masuk stok sebelum ganti hari
    assert.equal(st.inventory.meja ?? 0, beforeStock);
    assert.equal(getPendingOnlineOrderCount(st), 1);

    // Pesan tanaman hias online juga kena +15% & masuk pending
    const plantQuote = computeOnlinePrice(DECOR_PLANT_PRICES.bonsai);
    const plantOrd = orderPlantOnline(st, 'bonsai');
    assert.equal(plantOrd.ok, true);
    assert.equal(plantOrd.totalPrice, plantQuote.totalPrice);
    assert.equal(getPendingOnlineOrderCount(st), 2);

    // Besok pagi kurir tiba -> semua masuk stok gudang & daftar pending kosong
    const settled = deliverPendingOnlineOrdersMorning(st);
    assert.equal(settled.delivered, true);
    assert.equal(settled.totalItems, 2);
    assert.equal(st.inventory.meja, beforeStock + 1);
    assert.equal(st.plantStock?.bonsai, 1);
    assert.equal(getPendingOnlineOrderCount(st), 0);
  });

  it('beli tanaman hias langsung di Toko Cat, Dekor & Material Pasar RT 04: harga normal & langsung masuk plantStock', () => {
    const st = createInitialState();
    st.money = 500_000;
    const res = buyPlantInMarket(st, 'maple');
    assert.equal(res.ok, true);
    assert.equal(res.costPaid, DECOR_PLANT_PRICES.maple);
    assert.equal(st.plantStock?.maple, 1);
    assert.equal(st.money, 500_000 - DECOR_PLANT_PRICES.maple);
  });

  it('kompatibilitas save lama: pendingOnlineOrders undefined / rusak dibersihkan tanpa error', () => {
    const st = createInitialState();
    assert.equal(st.pendingOnlineOrders, undefined);
    assert.equal(getPendingOnlineOrderCount(st), 0);
    const emptyRes = deliverPendingOnlineOrdersMorning(st);
    assert.equal(emptyRes.delivered, false);

    // Simulasi save rusak dengan entry tidak valid
    st.pendingOnlineOrders = [
      { id: 'bad', kind: 'invalid' as 'furniture', itemId: 'x', label: 'X', quantity: 1, basePrice: 1, shippingFee: 0, orderedDay: 1 },
      { id: 'ok1', kind: 'furniture', itemId: 'kipas', label: 'Kipas Angin', quantity: 2, basePrice: 100_000, shippingFee: 15_000, orderedDay: 1 },
    ];
    const cleaned = ensurePendingOnlineOrders(st);
    assert.equal(cleaned.length, 1);
    assert.equal(cleaned[0].itemId, 'kipas');
    assert.equal(getPendingOnlineOrderCount(st), 2);
  });

  it('Fast Travel Peta Kos menyediakan rute langsung ke Pasar RT 04', () => {
    const st = createInitialState();
    const spots = buildFastTravelSpots(st);
    const pasar = spots.find((s) => s.id === 'pasar');
    assert.ok(pasar, 'Spot fast travel Pasar RT 04 harus tersedia');
    assert.equal(pasar.zone, 'market');
    assert.equal(pasar.unlocked, true);
  });
});

describe('Pilihan pengiriman Toko Online', () => {
  it('instan membayar harga katalog +30% dan tidak mempercepat paket reguler', () => {
    const st = createInitialState();
    st.money = 3_000_000;
    const before = st.inventory.meja_bagus ?? 0;
    const plantBefore = st.plantStock?.bonsai ?? 0;
    const regular = orderPlantOnline(st, 'bonsai');
    assert.equal(regular.totalPrice, 86_500);
    const instant = orderFurnitureOnline(st, 'meja_bagus', 2, 0, 'instant');
    assert.equal(instant.totalPrice, 1_430_000);
    assert.equal(instant.shippingFee, 330_000);
    assert.equal(st.inventory.meja_bagus, before + 2);
    assert.equal(instant.pendingCount, 1);
    assert.equal(st.plantStock?.bonsai ?? 0, plantBefore);
    assert.equal(st.money, 1_483_500);
    assert.equal(deliverPendingOnlineOrdersMorning(st).totalItems, 1);
    assert.equal(st.inventory.meja_bagus, before + 2);
    assert.equal(st.plantStock?.bonsai, plantBefore + 1);
    assert.equal(deliverPendingOnlineOrdersMorning(st).delivered, false);
  });

  it('tanaman instan masuk stok sekali dan saldo pas boleh digunakan', () => {
    const st = createInitialState();
    const before = st.plantStock?.maple ?? 0;
    st.money = 234_000;
    assert.equal(orderPlantOnline(st, 'maple', 'instant').ok, true);
    assert.equal(st.money, 0);
    assert.equal(deliverPendingOnlineOrdersMorning(st).totalItems, 0);
    assert.equal(st.plantStock?.maple, before + 1);
  });

  it('saldo cukup untuk besok saja tidak boleh terpotong untuk instan', () => {
    const st = createInitialState();
    st.money = 90_000;
    const before = structuredClone(st);
    assert.equal(orderPlantOnline(st, 'bonsai', 'instant').ok, false);
    assert.deepEqual(st, before);
    assert.equal(orderPlantOnline(st, 'bonsai').ok, true);
    assert.equal(getPendingOnlineOrderCount(st), 1);
  });
});
