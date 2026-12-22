import { tenantGreeting } from '../src/ui/modals/tenant/greeting.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState, RoomState, TenantData } from '../src/types.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { ensureStoryProgress } from '../src/story/story.ts';
import { TENANT_SIDE_STORIES } from '../src/story/sideStories.ts';
import { createRandomComplaintForRoom } from '../src/game/tenant/complaints.ts';
import {
  DRAMA_KINDS,
  pickDramaKind,
  weightDramaKind,
} from '../src/game/tenant/dramaRules.ts';
import { computeTenantLoyalty, recordTenantDecision } from '../src/game/tenant/tenantLoyalty.ts';
import {
  describeTenantRoutine,
  evaluateTenantPersonality,
  getTenantRoutineProfile,
  getTraitBehavior,
  getTraitLoyaltyModifier,
} from '../src/game/tenant/tenantPersonality.ts';
import {
  evaluateTenantMemory,
  evaluateTenantStayReasons,
  getTenantDecisionMemory,
} from '../src/game/tenant/tenantMemory.ts';
import {
  describeComplaintResolutionHint,
  evaluateComplaintVariety,
  evaluateContractNegotiations,
  evaluateDramaVariety,
  evaluateTenantInteractions,
  findTenantInteractionPartner,
  getTenantNegotiationInsight,
} from '../src/game/tenant/tenantSocialAudit.ts';
import {
  evaluateAlumniRelations,
  evaluateTenantStories,
  getAvailableSideStoriesForTenant,
} from '../src/game/tenant/tenantStoryAudit.ts';
import { tryTriggerAlumniGiftEvent } from '../src/story/socialLifeEvents.ts';
import { renderRoomsTab } from '../src/ui/phone/roomsTab.ts';
import { renderTenantLifeCard } from '../src/ui/phone/tenantLifeCard.ts';

function makeTenant(overrides: Partial<TenantData> = {}): TenantData {
  return {
    id: 'tenant_c_1',
    name: 'Budi Santoso',
    archetype: 'karyawan',
    archetypeLabel: 'Karyawan',
    bio: 'Karyawan kantoran',
    wishSummary: 'Kamar nyaman',
    preferredFurniture: [],
    excuse: 'Lagi nunggu gajian',
    dailyBudget: 600_000,
    hasHijab: false,
    hasCap: false,
    needsAC: false,
    wifiSensitive: false,
    lateChance: 0.05,
    messiness: 0.1,
    satisfaction: 80,
    rentStatus: 'paid',
    missedPayments: 0,
    daysStayed: 5,
    nextBillDay: 11,
    agreedRent: 250_000,
    matchScore: 0,
    trait: 'ramah',
    shirtColor: 0x3b82f6,
    pantsColor: 0x1e293b,
    hairColor: 0x1f2937,
    skinColor: 0xf1c27d,
    ...overrides,
  };
}

test('C-21: kepribadian memberi efek nyata pada loyalitas & perilaku penghuni', () => {
  assert.ok(getTraitLoyaltyModifier('ramah') > getTraitLoyaltyModifier('pelit'));
  assert.ok(getTraitBehavior('ramah').note.length > 10);
  assert.ok(getTraitBehavior('berisik').yardBias > getTraitBehavior('rapi').yardBias);

  const st = createInitialState('normal');
  st.rooms[0].tenant = makeTenant({ name: 'Budi', trait: 'ramah' });
  st.rooms[1].tenant = makeTenant({
    id: 'tenant_c_2',
    name: 'Sari',
    trait: 'pelit',
    archetype: 'mahasiswa',
  });
  const ramahLoyalty = computeTenantLoyalty(st, 101, st.rooms[0].tenant);
  const pelitLoyalty = computeTenantLoyalty(st, 102, st.rooms[1].tenant);
  assert.ok(ramahLoyalty > pelitLoyalty, 'penghuni ramah lebih loyal dari pelit');

  const audit = evaluateTenantPersonality(st);
  assert.equal(audit.tenantCount, 2);
  assert.equal(audit.rows.length, 2);
  assert.equal(audit.traitCounts.ramah, 1);
  assert.equal(audit.traitCounts.pelit, 1);
  assert.equal(audit.routineTypes, 2);
  assert.match(audit.advice, /Kepribadian/);
  assert.match(audit.summary, /2 penghuni/);
});

test('C-22: rutinitas harian mengikuti profesi & sifat penghuni', () => {
  const kar = getTenantRoutineProfile({ name: 'Budi', archetype: 'karyawan', trait: 'rapi' });
  const wfh = getTenantRoutineProfile({ name: 'Sari', archetype: 'wfh', trait: 'ramah' });
  const gamer = getTenantRoutineProfile({ name: 'Andi', archetype: 'gamer', trait: 'berisik' });
  assert.ok(kar.wakeHour >= 5.9 && kar.wakeHour <= 6.8);
  assert.ok(kar.returnHour >= 16 && kar.returnHour <= 18.25);
  assert.ok(wfh.outChance < kar.outChance, 'WFH lebih jarang keluar dari karyawan');
  assert.ok(gamer.sleepHour >= 22.2 && gamer.sleepHour <= 23.2);
  assert.notEqual(kar.departHour, wfh.departHour);

  const desc = describeTenantRoutine({ name: 'Budi', archetype: 'karyawan', trait: 'rapi' });
  assert.match(desc, /Rutinitas Karyawan/);
  assert.match(desc, /bangun/);
  assert.match(desc, /tidur/);
});

test('C-23: interaksi bermakna antarpenghuni memilih tetangga kamar lebih dulu', () => {
  const st = createInitialState('normal');
  assert.equal(findTenantInteractionPartner(st, 0), null);
  st.rooms[0].tenant = makeTenant({ name: 'Budi', trait: 'ramah' });
  assert.equal(findTenantInteractionPartner(st, 0), null);

  st.rooms[1].tenant = makeTenant({ id: 'tenant_c_2', name: 'Sari', trait: 'rapi' });
  const partner = findTenantInteractionPartner(st, 0);
  assert.ok(partner);
  assert.equal(partner?.partnerRoomId, 102);
  assert.equal(partner?.partnerRoomIndex, 1);
  assert.equal(partner?.partnerName, 'Sari');
  assert.equal(partner?.relation, 'harmony');
  assert.match(partner?.label ?? '', /Ngobrol/);
  assert.ok((partner?.satisfactionGain ?? 0) >= 4);

  const audit = evaluateTenantInteractions(st);
  assert.equal(audit.tenantCount, 2);
  assert.equal(audit.pairs.length, 1);
  assert.equal(audit.harmonyPairs, 1);
  assert.match(audit.summary, /1 pasangan/);
});

test('C-24: variasi keluhan & cara penyelesaiannya tetap aman untuk tes lama', () => {
  const fresh = createInitialState('normal');
  const empty = evaluateComplaintVariety(fresh);
  assert.equal(empty.activeCount, 0);
  assert.ok(empty.totalKinds >= 8);

  const st = createInitialState('normal');
  st.rooms[0].tenant = makeTenant();
  st.rooms[0].tenant.complaint = {
    id: 'c1',
    kind: 'mati_lampu',
    message: 'Lampu mati',
    rewardMoney: 0,
    repairCost: 95_000,
    resolved: false,
  };
  const active = evaluateComplaintVariety(st);
  assert.equal(active.activeCount, 1);
  assert.deepEqual(active.activeKinds, ['mati_lampu']);
  assert.match(active.summary, /1 keluhan aktif/);
  assert.match(describeComplaintResolutionHint(st.rooms[0].tenant.complaint), /Mini-game/);
  assert.match(
    describeComplaintResolutionHint({
      id: 'c2',
      kind: 'ac',
      message: 'Minta AC',
      rewardMoney: 0,
      resolved: false,
    }),
    /Toko/
  );
  st.rooms[0].tenant.complaint.resolved = true;
  const resolved = evaluateComplaintVariety(st);
  assert.equal(resolved.activeCount, 0);
  assert.equal(resolved.resolvedByEmergency, 1);

  // Pesan keluhan bervariasi menurut hari tanpa mengubah jenis/hadiah/undian.
  const room = { id: 103, furniture: { ac: false } } as unknown as RoomState;
  const dayA = createRandomComplaintForRoom(room, 7, () => 0);
  const dayB = createRandomComplaintForRoom(room, 8, () => 0);
  assert.equal(dayA.kind, 'mati_lampu');
  assert.equal(dayB.kind, 'mati_lampu');
  assert.notEqual(dayA.message, dayB.message);
});

test('C-25: penghuni mengingat keputusan Juragan', () => {
  const st = createInitialState('normal');
  st.rooms[0].tenant = makeTenant({ name: 'Budi Santoso' });
  assert.equal(getTenantDecisionMemory(st, 101, 'Budi Santoso').total, 0);
  assert.equal(evaluateTenantMemory(st).rememberedCount, 0);

  recordTenantDecision(st, 101, st.rooms[0].tenant, 'kasih_tempo');
  recordTenantDecision(st, 101, st.rooms[0].tenant, 'tagih_penuh');
  const mem = getTenantDecisionMemory(st, 101, 'Budi Santoso');
  assert.equal(mem.total, 2);
  assert.equal(mem.positive, 1);
  assert.equal(mem.negative, 1);
  assert.equal(mem.lastKind, 'tagih_penuh');
  assert.match(mem.line, /Ingatan/);
  assert.match(mem.line, /1 baik/);
  assert.match(mem.line, /1 kurang/);

  const audit = evaluateTenantMemory(st);
  assert.equal(audit.rememberedCount, 1);
  assert.match(audit.summary, /menyimpan ingatan/);
});

test('C-26: alasan penghuni bertahan atau pindah dijelaskan dari faktor nyata', () => {
  const fresh = createInitialState('normal');
  assert.equal(evaluateTenantStayReasons(fresh).tenantCount, 0);

  const st = createInitialState('normal');
  st.rooms[0].tenant = makeTenant({
    name: 'Budi',
    trait: 'ramah',
    satisfaction: 90,
    daysStayed: 40,
    agreedRent: 250_000,
    dailyBudget: 600_000,
    depositPaid: 250_000,
  });
  st.rooms[1].tenant = makeTenant({
    id: 'tenant_c_2',
    name: 'Sari',
    trait: 'pelit',
    satisfaction: 30,
    daysStayed: 2,
    agreedRent: 500_000,
    dailyBudget: 300_000,
    moveOutOnCycleEnd: true,
  });
  const ev = evaluateTenantStayReasons(st);
  assert.equal(ev.rows.length, 2);
  const budi = ev.rows.find((r) => r.roomId === 101);
  const sari = ev.rows.find((r) => r.roomId === 102);
  assert.equal(budi?.verdict, 'betah');
  assert.equal(sari?.verdict, 'ingin_pindah');
  assert.ok(budi?.factors.some((f) => f.includes('Deposit')));
  assert.ok(sari?.factors.some((f) => f.includes('pamit pindah')));
  assert.ok(ev.betahCount >= 1 && ev.pindahCount >= 1);
  assert.match(sari?.advice ?? '', /berisiko pindah/);
});

test('C-27: negosiasi harga & opsi perpanjangan kontrak ditampilkan', () => {
  const st = createInitialState('normal');
  st.rooms[0].tenant = makeTenant({
    name: 'Budi',
    agreedRent: 250_000,
    dailyBudget: 600_000,
  });
  const insight = getTenantNegotiationInsight(st, 101);
  assert.ok(insight);
  assert.ok((insight?.renewalOptions.length ?? 0) >= 3);
  const optionsText = (insight?.renewalOptions ?? []).join(' | ');
  assert.match(optionsText, /Bulanan/);
  assert.match(optionsText, /Mingguan/);
  assert.match(optionsText, /3 Bulan/);
  assert.match(insight?.line ?? '', /Nego & kontrak/);

  st.rooms[0].tenant.rentNegotiation = {
    proposedRent: 600_000,
    offerRent: 450_000,
    reasons: ['AC Dingin'],
    day: st.day,
    status: 'pending',
  };
  const nego = getTenantNegotiationInsight(st, 101);
  assert.equal(nego?.offerRent, 450_000);
  assert.ok((nego?.suggestedCounter ?? 0) > 0);
  const audit = evaluateContractNegotiations(st);
  assert.equal(audit.negotiatingCount, 1);
  assert.match(audit.advice, /menawar/);
});

test('C-28: konflik kecil baru bisa dimediasi & dievaluasi', () => {
  assert.equal(DRAMA_KINDS.length, 8);
  for (const kind of ['parkir_motor', 'piring_numpuk', 'antre_jemuran', 'rebutan_kamar_mandi']) {
    assert.ok(DRAMA_KINDS.includes(kind as (typeof DRAMA_KINDS)[number]), `jenis ${kind} ada`);
  }
  const rapi = makeTenant({ name: 'A', trait: 'rapi' });
  const ramah = makeTenant({ name: 'B', trait: 'ramah' });
  assert.ok(
    weightDramaKind('piring_numpuk', [rapi, rapi], 'neutral') >
      weightDramaKind('piring_numpuk', [ramah, ramah], 'neutral')
  );

  const st = createInitialState('normal');
  const fresh = evaluateDramaVariety(st);
  assert.equal(fresh.totalKinds, DRAMA_KINDS.length);
  assert.equal(fresh.verdict, 'cukup');

  st.rooms[0].tenant = makeTenant({ name: 'Budi' });
  st.rooms[1].tenant = makeTenant({ id: 'tenant_c_2', name: 'Sari' });
  const picked = pickDramaKind(
    st,
    [st.rooms[0].tenant, st.rooms[1].tenant],
    'neutral',
    () => 0
  );
  assert.ok(picked && DRAMA_KINDS.includes(picked));
  st.activeDrama = {
    id: 'd1',
    kind: 'parkir_motor',
    title: 'Motor Saling Menghalangi',
    desc: 'Motor Budi menghalangi motor Sari.',
    roomIndex: 0,
    tenantA: 'Budi',
    tenantB: 'Sari',
    dayTriggered: st.day,
    resolved: false,
  };
  const active = evaluateDramaVariety(st);
  assert.equal(active.activeTitle, 'Motor Saling Menghalangi');
  assert.match(active.advice, /konflik aktif/);
});

test('C-29: cerita personal penghuni lama terbuka setelah minimal hari tinggal', () => {
  const totalStories = TENANT_SIDE_STORIES.length;
  const longStory = TENANT_SIDE_STORIES.find((s) => s.id === 'kenangan_penghuni_lama');
  assert.ok(longStory && (longStory.minDaysStayed ?? 0) >= 30);

  const fresh = createInitialState('normal');
  const empty = evaluateTenantStories(fresh);
  assert.equal(empty.totalStories, totalStories);
  assert.equal(empty.longStayStories, 4);
  assert.equal(empty.tenantCount, 0);

  fresh.rooms[0].tenant = makeTenant({ name: 'Budi', daysStayed: 10 });
  const young = evaluateTenantStories(fresh);
  assert.ok((young.rows[0]?.availableCount ?? 0) > 0);
  assert.equal(young.rows[0]?.longStayAvailable, 0);

  const availYoung = getAvailableSideStoriesForTenant([], { name: 'Budi', daysStayed: 10 });
  assert.equal(availYoung.some((s) => s.id === 'kenangan_penghuni_lama'), false);
  const availOld = getAvailableSideStoriesForTenant([], { name: 'Budi', daysStayed: 60 });
  assert.equal(availOld.some((s) => s.id === 'kenangan_penghuni_lama'), true);
  assert.equal(availOld.some((s) => s.id === 'reuni_alumni_kos'), false);
  const availChain = getAvailableSideStoriesForTenant(
    ['kenangan_penghuni_lama_Budi'],
    { name: 'Budi', daysStayed: 60 }
  );
  assert.equal(availChain.some((s) => s.id === 'reuni_alumni_kos'), true);
});

test('C-30: hubungan sosial dengan alumni & event kunjungan alumni', () => {
  const fresh = createInitialState('normal');
  const empty = evaluateAlumniRelations(fresh);
  assert.equal(empty.alumniCount, 0);
  assert.equal(empty.nextGiftInDays, null);
  assert.match(empty.summary, /Belum ada alumni/);

  const st = createInitialState('normal');
  st.day = 12;
  const sp = ensureStoryProgress(st);
  sp.alumni = [{ name: 'Fajar', roomId: 101, day: 5, archetype: 'karyawan' }];
  const ev = evaluateAlumniRelations(st);
  assert.equal(ev.alumniCount, 1);
  assert.equal(ev.closeCount, 1);
  assert.equal(ev.rows[0]?.tier, 'dekat');
  assert.equal(ev.nextGiftInDays, 0);
  assert.match(ev.rows[0]?.note ?? '', /Fajar/);
  assert.match(ev.summary, /1 alumni/);

  let step = 0;
  const fixedRng = () => [0.2, 0.0, 0.9][step++] ?? 0.9;
  const gift = tryTriggerAlumniGiftEvent(st, fixedRng);
  assert.equal(gift.triggered, true);
  assert.equal(gift.kind, 'kunjungan_alumni');
  assert.ok((gift.ratingDelta ?? 0) > 0);
  assert.match(gift.waMessage ?? '', /Fajar/);
});

test('kartu Evaluasi Penghuni & Simulasi Kehidupan tampil di HP → Kamar Kos', () => {
  const st: GameState = createInitialState('normal');
  st.rooms[0].tenant = makeTenant({
    name: 'Budi',
    trait: 'ramah',
    archetype: 'karyawan',
    satisfaction: 85,
    daysStayed: 45,
  });
  const card = renderTenantLifeCard(st);
  assert.match(card, /Evaluasi Penghuni &amp; Simulasi Kehidupan/);
  assert.match(card, /Kepribadian &amp; rutinitas profesi/);
  assert.match(card, /Interaksi antarpenghuni/);
  assert.match(card, /Variasi keluhan &amp; cara selesai/);
  assert.match(card, /Ingatan keputusan Juragan/);
  assert.match(card, /Alasan penghuni bertahan\/pindah/);
  assert.match(card, /Negosiasi harga &amp; perpanjangan kontrak/);
  assert.match(card, /Konflik kecil &amp; mediasi/);
  assert.match(card, /Cerita personal penghuni lama/);
  assert.match(card, /Hubungan sosial dengan alumni/);
  assert.ok(card.length > 200);

  const html = renderRoomsTab(st);
  assert.match(html, /class="phone-app-header rooms-header"/);
  assert.match(html, /Kamar Kos/);
  assert.match(html, /Evaluasi Penghuni &amp; Simulasi Kehidupan/);
  assert.doesNotMatch(html, /C-\d+/);
});

test('Sapaan mengingat keputusan selama tiga hari, masalah mendesak didahulukan', () => {
  const st = createInitialState('normal');
  const room = st.rooms[0];
  const t = makeTenant({ name: 'Sari', rentStatus: 'paid' });
  room.tenant = t;
  room.lampBroken = false;
  const greeting = () => tenantGreeting(st, room, t, 250_000).text;
  recordTenantDecision(st, room.id, t, 'kasih_tempo');
  assert.match(greeting(), /waktu tambahan/);
  room.lampBroken = true;
  assert.match(greeting(), /Lampu kamar/);
  room.lampBroken = false;
  st.day += 3;
  assert.doesNotMatch(greeting(), /waktu tambahan/);
});
