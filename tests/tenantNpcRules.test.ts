import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import type { GameState, TenantData } from '../src/types.ts';
import {
  complaintCapacity,
  countActiveComplaints,
  canSpawnComplaint,
  complaintCandidates,
  complaintCheckIntervalSec,
  COMPLAINT_MAX_SLOTS,
} from '../src/game/tenant/complaintCapacity.ts';
import {
  canTriggerDrama,
  computeDramaChance,
} from '../src/game/tenant/dramaRules.ts';
import {
  computeTenantLoyalty,
  decisionLoyaltyBonus,
  describeLoyalty,
  describeTenantLoyaltyLine,
  loyaltyLateChanceMultiplier,
  loyaltyPatienceBonus,
  recordTenantDecision,
  MOVE_OUT_REASONS,
} from '../src/game/tenant/tenantLoyalty.ts';
import { evaluateZeroSatisfactionMoveOut } from '../src/game/core/qaResilience.ts';
import { ensureStoryProgress } from '../src/story/story.ts';

function makeTenant(overrides: Partial<TenantData> = {}): TenantData {
  return {
    id: 't1',
    name: 'Budi',
    archetype: 'mahasiswa',
    archetypeLabel: 'Mahasiswa',
    bio: 'Anak kos',
    wishSummary: 'Kamar tenang',
    preferredFurniture: ['kasur'],
    excuse: 'Belum gajian',
    dailyBudget: 400_000,
    shirtColor: 0x3b82f6,
    pantsColor: 0x1e293b,
    skinColor: 0xe6b89c,
    hairColor: 0x1c1917,
    hasHijab: false,
    hasCap: false,
    needsAC: false,
    wifiSensitive: false,
    messiness: 0.3,
    lateChance: 0.15,
    rentStatus: 'paid',
    daysStayed: 0,
    missedPayments: 0,
    agreedRent: 400_000,
    matchScore: 0,
    satisfaction: 74,
    ...overrides,
  };
}

/** State dengan `count` kamar terisi (sebagian bisa membawa keluhan aktif). */
function makeOccupiedState(count: number, withComplaintRooms = 0): GameState {
  const st = createInitialState('normal');
  const base = st.rooms[0];
  st.rooms = Array.from({ length: Math.max(count, 1) }, (_, i) => ({
    ...base,
    id: 101 + i,
    tenant: makeTenant({ name: `Penghuni ${i + 1}` }),
  }));
  for (let i = 0; i < withComplaintRooms && i < st.rooms.length; i++) {
    st.rooms[i].tenant!.complaint = {
      id: `c${i}`,
      kind: 'mati_lampu',
      message: 'Lampu mati',
      rewardMoney: 0,
      resolved: false,
    };
  }
  return st;
}

test('P4-23/P4-24: kapasitas keluhan mengikuti jumlah penghuni, bukan 1 untuk semua', () => {
  assert.equal(complaintCapacity(0), 0);
  assert.equal(complaintCapacity(1), 1);
  assert.equal(complaintCapacity(3), 1);
  assert.equal(complaintCapacity(4), 2);
  assert.equal(complaintCapacity(6), 2);
  assert.equal(complaintCapacity(7), 3);
  assert.equal(complaintCapacity(10), COMPLAINT_MAX_SLOTS);
  assert.equal(complaintCapacity(12), COMPLAINT_MAX_SLOTS);

  // Kos 6 kamar: 1 keluhan aktif belum memblokir penghuni lain (dulu diblokir total).
  const six = makeOccupiedState(6, 1);
  assert.equal(countActiveComplaints(six.rooms), 1);
  assert.equal(canSpawnComplaint(six.rooms), true);
  assert.equal(complaintCandidates(six.rooms).length, 5);

  // Setelah 2 keluhan aktif (kapasitas 6 penghuni = 2), keluhan baru ditahan.
  const full = makeOccupiedState(6, 2);
  assert.equal(canSpawnComplaint(full.rooms), false);

  // Kos kecil 3 kamar tetap 1 slot agar tidak dibanjiri.
  const three = makeOccupiedState(3, 1);
  assert.equal(canSpawnComplaint(three.rooms), false);

  // Interval cek lebih cepat di kos ramai.
  assert.ok(complaintCheckIntervalSec(12) < complaintCheckIntervalSec(3));
});

test('P4-25: jenis drama yang sama tidak muncul berulang dalam waktu dekat', async () => {
  const { recordDramaKind, blockedDramaKinds, pickDramaKind } = await import(
    '../src/game/tenant/dramaRules.ts'
  );
  const st = makeOccupiedState(4);
  st.day = 10;
  recordDramaKind(st, 'musik_malam');

  // Masih dalam masa jeda → terblokir.
  assert.deepEqual(blockedDramaKinds(st), ['musik_malam']);
  for (let i = 0; i < 20; i++) {
    const kind = pickDramaKind(st, [st.rooms[0].tenant, st.rooms[1].tenant], 'neutral');
    assert.ok(kind && kind !== 'musik_malam', `jenis ${kind} tidak boleh berulang`);
  }

  // Setelah jeda 12 hari, jenis itu boleh muncul lagi.
  st.day = 22;
  assert.deepEqual(blockedDramaKinds(st), []);
});

test('P4-26: peluang drama dasar 45% setelah jeda dan dibatasi maksimal 65%', () => {
  const calm = makeOccupiedState(2);
  const chance = computeDramaChance(calm);
  assert.ok(chance >= 0.4 && chance <= 0.46, `peluang dasar sekitar 45%, dapat ${chance}`);

  // Kos ramai + banyak gesekan tidak boleh melewati 65%.
  const busy = makeOccupiedState(12);
  busy.rooms.forEach((r, i) => {
    r.tenant!.trait = i % 2 === 0 ? 'berisik' : 'jorok';
    r.tenant!.archetype = i % 2 === 0 ? 'gamer' : 'karyawan';
  });
  const busyChance = computeDramaChance(busy);
  assert.ok(busyChance > chance, 'kos ramai & berisik lebih rawan drama');
  assert.ok(busyChance <= 0.65, `peluang dibatasi 65%, dapat ${busyChance}`);

  // Drama hanya boleh setelah jeda 2 hari & tidak ada drama aktif.
  const st = makeOccupiedState(4);
  st.day = 5;
  st.lastDramaDay = 5;
  assert.equal(canTriggerDrama(st), false);
  st.day = 7;
  assert.equal(canTriggerDrama(st), true);
  st.activeDrama = {
    id: 'd1',
    kind: 'musik_malam',
    title: 'x',
    desc: 'x',
    roomIndex: 0,
    tenantA: 'A',
    tenantB: 'B',
    dayTriggered: 7,
    resolved: false,
  };
  assert.equal(canTriggerDrama(st), false);
});

test('P4-27: bobot jenis drama mengikuti sifat penghuni & hubungan tetangga', async () => {
  const { weightDramaKind } = await import('../src/game/tenant/dramaRules.ts');
  const noisy = makeTenant({ name: 'A', trait: 'berisik', archetype: 'gamer' });
  const messy = makeTenant({ name: 'B', trait: 'jorok' });
  const calm = makeTenant({ name: 'C', trait: 'rapi' });

  const noisyMusic = weightDramaKind('musik_malam', [noisy, calm], 'clash');
  const calmMusic = weightDramaKind('musik_malam', [calm, calm], 'harmony');
  assert.ok(noisyMusic > calmMusic, 'penghuni berisik & bentrok lebih mungkin bikin drama musik');

  const messyTerrace = weightDramaKind('teras_berantakan', [messy, calm], 'neutral');
  const calmTerrace = weightDramaKind('teras_berantakan', [calm, calm], 'neutral');
  assert.ok(messyTerrace > calmTerrace, 'penghuni jorok lebih mungkin bikin teras berantakan');

  const harmonyCook = weightDramaKind('masak_bareng', [calm, calm], 'harmony');
  const clashCook = weightDramaKind('masak_bareng', [calm, calm], 'clash');
  assert.ok(harmonyCook > clashCook, 'tetangga harmoni lebih sering masak bareng');
});

test('P4-28: alasan pindah punya variasi teks yang berbeda per penyebab', async () => {
  const { describeMoveOutReason, MOVE_OUT_REASON_IDS } = await import(
    '../src/game/tenant/tenantLoyalty.ts'
  );
  const reasons = [...MOVE_OUT_REASON_IDS];
  assert.equal(reasons.length, Object.keys(MOVE_OUT_REASONS).length);
  assert.ok(reasons.length >= 6, 'minimal 6 alasan pindah');

  const seen = new Set<string>();
  for (const id of reasons) {
    const text = describeMoveOutReason(id, 'Budi', 101);
    assert.ok(text.waText.length > 20, `WA ${id} harus jelas`);
    assert.ok(text.eventText.includes('Budi'));
    assert.ok(text.eventText.includes('101'));
    seen.add(text.waText);
  }
  assert.equal(seen.size, reasons.length, 'setiap alasan pindah punya pesan WA berbeda');
});

test('P4-29: loyalitas dihitung dari kepuasan, lama tinggal, tunggakan, & keputusan', () => {
  const st = makeOccupiedState(3);
  const t = st.rooms[0].tenant!;
  const roomId = st.rooms[0].id;
  t.satisfaction = 90;
  t.daysStayed = 20;
  const high = computeTenantLoyalty(st, roomId, t);
  assert.ok(high >= 60, `penghuni puas & lama tinggal harus loyal, dapat ${high}`);

  t.satisfaction = 30;
  t.daysStayed = 0;
  const low = computeTenantLoyalty(st, roomId, t);
  assert.ok(low < high, 'kepuasan & masa tinggal menurunkan loyalitas');

  // Nunggak menurunkan loyalitas.
  t.missedPayments = 3;
  const late = computeTenantLoyalty(st, roomId, t);
  assert.ok(late < low, 'tunggakan menurunkan loyalitas');

  // Efek loyalitas: lebih sabar & lebih disiplin.
  assert.equal(loyaltyPatienceBonus(90), 2);
  assert.equal(loyaltyPatienceBonus(30), 0);
  assert.ok(loyaltyLateChanceMultiplier(90) < loyaltyLateChanceMultiplier(20));
  assert.ok(loyaltyLateChanceMultiplier(90) >= 0.6 && loyaltyLateChanceMultiplier(0) <= 1.15);
  assert.equal(describeLoyalty(85).label, 'Setia');
  assert.equal(describeLoyalty(5).label, 'Hampir pergi');
  assert.match(describeTenantLoyaltyLine(st, roomId, t), /Kesetiaan:/);
});

test('P4-29: penghuni loyal diberi tambahan hari sabar sebelum pamit', () => {
  const loyal = makeOccupiedState(1);
  const roomId = loyal.rooms[0].id;
  loyal.rooms[0].tenant!.satisfaction = 3;
  loyal.rooms[0].tenant!.daysStayed = 30;
  const loyalScore = computeTenantLoyalty(loyal, roomId, loyal.rooms[0].tenant!);
  // Kepuasan 3% menahan skor, tapi masa tinggal panjang + tanpa tunggakan tetap menambah.
  assert.ok(loyalScore >= 18, `loyalitas penghuni lama minimal 18, dapat ${loyalScore}`);

  // Hari ke-3 belum keluar (loyalitas menambah kesabaran), tetapi akhirnya tetap pindah.
  let moved = false;
  for (let day = 0; day < 5; day++) {
    const res = evaluateZeroSatisfactionMoveOut(loyal, 0);
    if (res.movedOut) {
      moved = true;
      break;
    }
  }
  assert.equal(moved, true, 'penghuni dengan kepuasan kritis tetap akhirnya pindah');
});

test('P4-30: keputusan Juragan tercatat & memberi efek jangka panjang pada loyalitas', () => {
  const st = makeOccupiedState(2);
  const t = st.rooms[0].tenant!;

  const forgiven = recordTenantDecision(st, 101, t, 'kasih_tempo');
  assert.ok(forgiven.loyaltyDelta > 0);
  assert.equal(decisionLoyaltyBonus(st, 'Penghuni 1', 101), forgiven.loyaltyDelta);

  const evicted = recordTenantDecision(st, 101, t, 'usir');
  assert.ok(evicted.loyaltyDelta < 0);
  assert.ok(decisionLoyaltyBonus(st, 'Penghuni 1', 101) < 0, 'efek jangka panjang tersimpan');

  // Loyalitas berubah sesuai akumulasi keputusan.
  const roomId = st.rooms[0].id;
  const before = computeTenantLoyalty(st, roomId, t);
  recordTenantDecision(st, roomId, t, 'selesaikan_keluhan');
  recordTenantDecision(st, roomId, t, 'selesaikan_keluhan');
  const after = computeTenantLoyalty(st, roomId, t);
  assert.ok(after >= before, 'menyelesaikan keluhan tidak menurunkan loyalitas');

  // Log dibatasi agar save tetap ringkas.
  for (let i = 0; i < 60; i++) recordTenantDecision(st, roomId, t, 'kasih_tempo');
  assert.ok((ensureStoryProgress(st).tenantDecisionLog ?? []).length <= 40);
});
