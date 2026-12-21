import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { generateProspectiveTenant } from '../src/data/data.ts';
import { computeHudAlerts } from '../src/game/economy/roomRent.ts';
import { computeLevelXpProgress } from '../src/game/core/levelProgress.ts';
import { ensureStoryProgress, MAX_STORY_LEVEL, STORY_CHAPTERS } from '../src/story/story.ts';
import {
  computeHudRoomsSummary,
  formatHudUpcomingDueLabel,
  updateHUD,
  type HudCache,
  type HudElements,
  type HudUpdateHost,
} from '../src/ui/hud/updateHud.ts';

class FakeEl {
  public writes = 0;
  public readonly style: { width: string } = { width: '' };
  public readonly dataset: Record<string, string> = {};
  public readonly attrs = new Map<string, string>();
  public readonly classList = {
    add: () => {},
    remove: () => {},
    toggle: () => {},
    contains: () => false,
  };
  public title = '';
  private text = '';

  public get textContent(): string {
    return this.text;
  }

  public set textContent(value: string) {
    this.text = value;
    this.writes += 1;
  }

  public setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }

  public getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }
}

function asEl(fake: FakeEl): HTMLElement {
  return fake as unknown as HTMLElement;
}

function makeHost() {
  const st = createInitialState('normal');
  const roomsPill = new FakeEl();
  const roomsVal = new FakeEl();
  const xpBar = new FakeEl();
  const xpFill = new FakeEl();
  const xpVal = new FakeEl();
  const elements: HudElements = {
    money: asEl(new FakeEl()),
    day: asEl(new FakeEl()),
    season: null,
    clock: asEl(new FakeEl()),
    phase: asEl(new FakeEl()),
    rating: asEl(new FakeEl()),
    energyFill: null,
    phoneBadge: null,
    objective: null,
    obj: asEl(new FakeEl()),
    sleepBtn: null,
    alerts: null,
    zoneBadge: null,
    bagBtn: null,
    bagVal: null,
    weatherChip: null,
    weatherTime: null,
    weatherIco: null,
    weatherDay: null,
    roomsPill: asEl(roomsPill),
    roomsVal: asEl(roomsVal),
    xpBar: asEl(xpBar),
    xpFill: asEl(xpFill),
    xpVal: asEl(xpVal),
  };
  const cache: HudCache = {
    money: '',
    day: '',
    clock: '',
    phase: '',
    rating: '',
    energy: -1,
    notif: -1,
    obj: '',
    alertsKey: '',
    chapReady: false,
    sleepRemind: false,
    lastMoney: null,
    lastRating: null,
    lastLevel: null,
  };
  const host: HudUpdateHost = {
    currentState: () => st,
    updateLaundryServeBar: () => {},
    elements,
    cache,
    openPhone: () => {},
    toast: () => {},
  };
  return { host, st, roomsPill, roomsVal, xpBar, xpFill, xpVal };
}

test('computeHudRoomsSummary menghitung kamar terisi dibanding total', () => {
  const st = createInitialState('normal');
  assert.equal(computeHudRoomsSummary(st).text, '0/3');
  st.rooms[0].tenant = generateProspectiveTenant(false);
  st.rooms[2].tenant = generateProspectiveTenant(false);
  const summary = computeHudRoomsSummary(st);
  assert.equal(summary.occupied, 2);
  assert.equal(summary.total, 3);
  assert.equal(summary.text, '2/3');
  assert.match(summary.ariaLabel, /Kamar terisi 2 dari 3/);
});

test('updateHUD menulis pill kamar terisi & bar XP hanya saat angkanya berubah', () => {
  const { host, st, roomsPill, roomsVal, xpBar, xpFill, xpVal } = makeHost();
  updateHUD(host);
  assert.equal(roomsVal.textContent, '0/3');
  assert.match(roomsPill.getAttribute('aria-label') ?? '', /Kamar terisi 0 dari 3/);
  assert.equal(xpVal.textContent, 'XP 0/5');
  assert.equal(xpFill.style.width, '0%');
  assert.equal(xpBar.getAttribute('aria-valuemax'), '5');
  assert.match(xpBar.getAttribute('aria-valuetext') ?? '', /Level 1: 0 dari 5 misi/);

  const base = { rooms: roomsVal.writes, xp: xpVal.writes };
  updateHUD(host);
  updateHUD(host);
  assert.deepEqual({ rooms: roomsVal.writes, xp: xpVal.writes }, base);

  // Penghuni masuk: pill kamar terisi & XP ikut naik (misi l1_tenant selesai).
  st.rooms[0].tenant = generateProspectiveTenant(false);
  updateHUD(host);
  assert.equal(roomsVal.textContent, '1/3');
  assert.equal(xpVal.textContent, 'XP 1/5');
  assert.equal(xpFill.style.width, '20%');
});

test('computeHudAlerts menandai tagihan mendekati jatuh tempo (H-1/H-2) tanpa dobel due', () => {
  const st = createInitialState('normal');
  st.day = 5;
  st.rooms[0].tenant = { ...generateProspectiveTenant(false), nextBillDay: 6, rentStatus: 'paid' };
  st.rooms[1].tenant = { ...generateProspectiveTenant(false), nextBillDay: 7, rentStatus: 'paid' };
  st.rooms[2].tenant = { ...generateProspectiveTenant(false), nextBillDay: 12, rentStatus: 'paid' };
  const alerts = computeHudAlerts(st);
  assert.equal(alerts.upcomingDueCount, 2);
  assert.equal(alerts.upcomingDueDays, 1);
  assert.equal(alerts.dueCount, 0);
  assert.match(alerts.key, /\|U2:1/);
  assert.equal(formatHudUpcomingDueLabel(2, 1), '⏳ 2 Tagihan H-1');

  // Penghuni yang sudah jatuh tempo masuk dueCount, bukan upcoming.
  st.rooms[0].tenant = { ...st.rooms[0].tenant!, nextBillDay: 5, rentStatus: 'due' };
  const after = computeHudAlerts(st);
  assert.equal(after.dueCount, 1);
  assert.equal(after.upcomingDueCount, 1);
  assert.equal(after.upcomingDueDays, 2);
});

test('computeLevelXpProgress menghitung XP dari misi bab aktif & MAX di level akhir', () => {
  const st = createInitialState('normal');
  const fresh = computeLevelXpProgress(st);
  assert.equal(fresh.level, 1);
  assert.equal(fresh.xp, 0);
  assert.equal(fresh.xpMax, 5);
  assert.equal(fresh.percent, 0);
  assert.equal(fresh.label, 'XP 0/5');
  assert.equal(fresh.maxLevel, false);

  st.trashSpots = st.trashSpots.map((t) => ({ ...t, active: false }));
  st.rooms = st.rooms.map((r) => ({ ...r, lampBroken: false }));
  const two = computeLevelXpProgress(st);
  assert.equal(two.xp, 2);
  assert.equal(two.percent, 40);
  assert.equal(two.label, 'XP 2/5');

  ensureStoryProgress(st).claimedChapters = STORY_CHAPTERS.map((c) => c.id);
  const done = computeLevelXpProgress(st);
  assert.equal(done.maxLevel, true);
  assert.equal(done.level, MAX_STORY_LEVEL);
  assert.equal(done.percent, 100);
  assert.equal(done.label, 'MAX');
});
