import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GameState, TenantData } from '../src/types.ts';
import type { DialogueOpenConfig } from '../src/ui/dialogue/NpcDialogueUI.ts';

(globalThis as { window?: unknown }).window ??= {};
const { openTenantModal } = await import('../src/ui/modals/tenantModal.ts');
const { createInitialState, createDefaultRiskState } = await import('../src/game/save/saveState.ts');

function tenant(overrides: Partial<TenantData> = {}): TenantData {
  return {
    id: 't1', name: 'Rina', archetype: 'mahasiswa', archetypeLabel: 'Mahasiswi', bio: '', wishSummary: '',
    preferredFurniture: [], excuse: 'Belum gajian', dailyBudget: 0, shirtColor: 0, pantsColor: 0, skinColor: 0,
    hairColor: 0, hasHijab: false, hasCap: false, needsAC: false, wifiSensitive: false, messiness: 0,
    lateChance: 0.3, rentStatus: 'paid', daysStayed: 99, missedPayments: 0, agreedRent: 300_000, matchScore: 0,
    ...overrides,
  } as TenantData;
}

function open(setup: (st: GameState) => void, opts?: { buDewiOpen?: boolean }) {
  const st = createInitialState('normal');
  setup(st);
  let cfg: DialogueOpenConfig | null = null;
  const calls: string[] = [];
  const impl: Record<string, (...args: never[]) => unknown> = {
    currentState: () => st,
    openRpgDialogue: (c: DialogueOpenConfig) => { cfg = c; },
    ensureRisk: () => (st.risk ??= createDefaultRiskState()),
    ensureDailyChores: () => (st.dailyChores ??= { day: st.day, coffeeSoldCount: 0 } as NonNullable<GameState['dailyChores']>),
    ensureDailySideStoryTopics: () => ({ day: st.day, ids: new Set<string>() }),
    hangoutDay: () => -1,
    isBuDewiOpen: () => opts?.buDewiOpen ?? false,
    scaleRewardByLevel: (x: number) => x,
  };
  const host = new Proxy({}, {
    get: (_, p: string) => (...args: never[]) => { calls.push(p); return impl[p]?.(...args); },
  });
  openTenantModal(host as Parameters<typeof openTenantModal>[0], 0);
  assert.ok(cfg, 'dialogue should open');
  const dialogue = cfg as DialogueOpenConfig;
  const labels = dialogue.choices.map((c) => c.label);
  const pick = (re: RegExp) => {
    const active = cfg as DialogueOpenConfig;
    const activeLabels = active.choices.map((x) => x.label);
    const c = active.choices.find((x) => re.test(x.label));
    assert.ok(c, `choice ${re} not found in ${activeLabels.join(' | ')}`);
    c.onSelect();
  };
  return { st, dialogue, labels, calls, pick, currentDialogue: () => cfg as DialogueOpenConfig };
}

test('no tenant in the room opens nothing', () => {
  const st = createInitialState('normal');
  st.rooms[0].tenant = null;
  let opened = false;
  const host = new Proxy({}, { get: (_, p) => () => (p === 'currentState' ? st : p === 'openRpgDialogue' ? (opened = true) : undefined) });
  openTenantModal(host as Parameters<typeof openTenantModal>[0], 0);
  assert.equal(opened, false);
});

test('penghuni tidak ditawari kopi, bingkisan hasil kebun tetap tersedia', () => {
  const empty = open(s => {
    s.money = 100_000;
    s.rooms[0].tenant = tenant();
  });
  assert.doesNotMatch(empty.labels.join(' | '), /kopi|☕|💝/i);
  assert.equal(empty.st.money, 100_000);
  assert.ok(empty.labels.some(label => label.startsWith('Ngobrol sebentar')));

  const stocked = open(s => {
    s.rooms[0].tenant = tenant();
    s.leftLotGarden = { plots: [], totalHarvested: 1 };
  });
  assert.ok(stocked.labels.some(label => label.includes('Bingkisan Sayur')));
  assert.doesNotMatch(stocked.labels.join(' | '), /kopi|☕/i);
});

test('due rent: collecting it pays the room rent and schedules the next bill', () => {
  const { st, dialogue, labels, pick } = open((s) => { s.rooms[0].tenant = tenant({ rentStatus: 'due' }); });
  assert.match(dialogue.text, /sewa untuk 10 hari, Rp 300[.]000/);
  assert.equal(labels.at(-1), 'Tutup obrolan');
  const before = st.money;
  pick(/^Terima uang sewa/);
  assert.equal(st.money - before, 300_000);
  assert.equal(st.rooms[0].tenant?.rentStatus, 'paid');
  assert.ok((st.rooms[0].tenant?.nextBillDay ?? 0) > st.day);
});

test('late rent offers polite, grace, force and evict in that order', () => {
  const { labels } = open((s) => { s.rooms[0].tenant = tenant({ rentStatus: 'late', missedPayments: 2 }); });
  const collect = labels.filter((l) => /^[1-4]\. /.test(l)).map((l) => l.slice(0, 2));
  assert.deepEqual(collect, ['1.', '2.', '3.', '4.']);
});

test('late rent after a grace period only leaves force-collect and evict', () => {
  const { labels } = open((s) => { s.day = 5; s.rooms[0].tenant = tenant({ rentStatus: 'late', politePayDay: 7 }); });
  assert.deepEqual(labels.filter((l) => /^[1-4]\. /.test(l)).map((l) => l.slice(0, 2)), ['3.', '4.']);
});

test('carried Bu Dewi order jumps to the top, ahead of the Ojol handoff', () => {
  const { labels, dialogue } = open((s) => {
    s.rooms[0].tenant = tenant({ complaint: { id: 'c1', kind: 'atap_bocor', message: 'Atap bocor!', resolved: false, repairCost: 80_000, rewardMoney: 0 } });
    s.ojolOrder = { ...s.ojolOrder, active: true, pickedUp: true, placedAtDoor: false, roomIndex: 0, itemLabel: 'Paket COD' };
    s.buDewiOrder = { roomIndex: 0, tenantName: 'Rina', itemLabel: 'Pecel Lele', cost: 20_000, tip: 4_500, paidUpfront: false, pickedUp: true, placedAtDoor: false, day: s.day };
    s.money = 10_000;
  });
  assert.match(labels[0], /Titipan Warung Bu Dewi/);
  assert.match(labels[1], /Serahkan Paket COD/);
  assert.match(dialogue.metaHtml ?? '', /Kendala Darurat/);
  const repair = dialogue.choices.find((c) => /^Panggil tukang/.test(c.label));
  assert.equal(repair?.disabled, true);
});

test('evicting a paid tenant asks confirmation first; canceling keeps tenant, confirming refunds and empties room', () => {
  const { st, pick, currentDialogue } = open((s) => { s.money = 500_000; s.rooms[0].tenant = tenant({ depositPaid: 150_000 }); });
  pick(/^Keluarkan dari Kamar/);
  // Must NOT evict on first click — confirmation dialogue opens instead!
  assert.equal(st.money, 500_000);
  assert.ok(st.rooms[0].tenant, 'tenant must still be in room before confirmation');
  assert.match(currentDialogue().speakerName, /Konfirmasi/);

  // Canceling keeps the tenant and money intact
  pick(/^Batal/);
  assert.equal(st.money, 500_000);
  assert.ok(st.rooms[0].tenant, 'canceling eviction must keep tenant');

  // Re-open and confirm eviction
  const second = open((s) => { s.money = 500_000; s.rooms[0].tenant = tenant({ depositPaid: 150_000 }); });
  second.pick(/^Keluarkan dari Kamar/);
  second.pick(/^Ya, Keluarkan dari Kamar/);
  assert.equal(second.st.money, 350_000);
  assert.equal(second.st.rooms[0].tenant, null);
});

test('direct Bu Dewi titipan offer di dialog langsung tidak mengirim WA', () => {
  const { st, pick, calls } = open(
    (s) => { s.rooms[0].tenant = tenant(); s.timeOfDay = 18; },
    { buDewiOpen: true }
  );
  const moneyBefore = st.money;
  pick(/^🍢 Tanya .*Mau Titip Warung Pecel Bu Dewi/);
  assert.ok(st.buDewiOrder);
  assert.equal(st.buDewiOrder?.viaWa, false);
  assert.equal(st.buDewiOrder?.status, 'accepted');
  assert.ok(st.money > moneyBefore);
  assert.equal(calls.includes('pushWaSimple'), false);
});

test('membatalkan titipan lewat dialog langsung juga tidak mengirim WA', () => {
  const { st, pick, calls } = open((s) => {
    s.money = 100_000;
    s.rooms[0].tenant = tenant();
    s.buDewiOrder = {
      roomIndex: 0, tenantName: 'Rina', itemLabel: 'Pecel Lele', cost: 20_000, tip: 4_500,
      paidUpfront: true, status: 'accepted', viaWa: false, pickedUp: false, day: s.day,
    };
  });
  pick(/^🙏 Maaf Lagi Sibuk/);
  assert.equal(st.buDewiOrder, null);
  assert.equal(st.money, 80_000);
  assert.equal(calls.includes('pushWaSimple'), false);
});

test('obrolan memakai hati penghuni kamar yang tepat dan kembali ke menu semula', async () => {
  const { addNpcAffinity, getTenantAffinityKey } = await import('../src/story/friendship.ts');
  const { st, pick, currentDialogue, dialogue } = open(s => {
    s.day = 3;
    const room = s.rooms[0];
    room.tenant = tenant({ daysStayed: 2, satisfaction: 90 });
    room.lampBroken = false;
    addNpcAffinity(s, getTenantAffinityKey('Rina', room.id, 1), 75);
  });
  const before = structuredClone(st);
  pick(/^Ngobrol sebentar/);
  assert.match(currentDialogue().text, /pulang ke kos/);
  currentDialogue().choices[0].onSelect();
  currentDialogue().choices[0].onSelect();
  assert.equal(currentDialogue(), dialogue);
  assert.deepEqual(st, before);
});

test('tagihan tetap didahulukan dan biaya tukang sesuai keluhan setelah obrolan', () => {
  const { st, dialogue, pick } = open(s => {
    s.money = 150_000;
    s.rooms[0].lampBroken = true;
    s.rooms[0].tenant = tenant({
      rentStatus: 'due', partialRentPaid: 50_000,
      complaint: { id: 'lamp', kind: 'mati_lampu', resolved: false, message: 'MCB turun', rewardMoney: 0, repairCost: 90_000 },
    });
  });
  assert.match(dialogue.text, /sisa sewa.*250.000/);
  assert.match(dialogue.metaHtml ?? '', /MCB turun/);
  pick(/^Panggil tukang/);
  assert.equal(st.money, 60_000);
  assert.equal(st.rooms[0].lampBroken, false);
  assert.equal(st.rooms[0].tenant?.complaint?.resolved, true);
});

test('sapaan lampu padam dan tempo tetap sesuai keadaan penghuni', () => {
  const lamp = open(s => {
    s.rooms[0].tenant = tenant({ complaint: { id: 'lamp', kind: 'mati_lampu', resolved: false, message: 'MCB turun', rewardMoney: 0, repairCost: 90_000 } });
  });
  assert.match(lamp.dialogue.text, /senter HP/);
  const { st, dialogue, pick } = open(s => {
    s.rooms[0].tenant = tenant({ rentStatus: 'late', missedPayments: 2 });
  });
  assert.match(dialogue.text, /nunggak sewa 2 hari.*Belum gajian/);
  pick(/^2\. Aku kasih tempo/);
  assert.equal(st.rooms[0].tenant?.politePayDay, st.day + 3);
});
