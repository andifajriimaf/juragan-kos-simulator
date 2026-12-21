import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
  formatHudClock,
  formatHudWeatherIcon,
  formatHudWeatherLabel,
  getHudMinuteOfDay,
  getHudWeatherKind,
  updateHUD,
  type HudCache,
  type HudElements,
  type HudUpdateHost,
} from '../src/ui/hud/updateHud.ts';
import { getCalendarDate } from '../src/ui/phone/calendarTab.ts';

class FakeEl {
  public writes = 0;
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
  st.day = 1;
  st.timeOfDay = 7.5;
  st.weather = 'sunny';

  const chip = new FakeEl();
  const timeEl = new FakeEl();
  const icoEl = new FakeEl();
  const dayEl = new FakeEl();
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
    weatherChip: asEl(chip),
    weatherTime: asEl(timeEl),
    weatherIco: asEl(icoEl),
    weatherDay: asEl(dayEl),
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
  return { host, st, chip, timeEl, icoEl, dayEl };
}

test('format chip Jam & Cuaca: jam 0–24, ikon & label cuaca, nama hari kalender', () => {
  assert.equal(getHudWeatherKind(undefined), 'sunny');
  assert.equal(getHudWeatherKind('sunny'), 'sunny');
  assert.equal(getHudWeatherKind('rain'), 'rain');
  assert.equal(getHudWeatherKind('snow'), 'snow');
  assert.equal(formatHudWeatherIcon('sunny'), '☀️');
  assert.equal(formatHudWeatherIcon('rain'), '🌧️');
  assert.equal(formatHudWeatherIcon('snow'), '❄️');
  assert.equal(formatHudWeatherLabel('sunny'), 'Cerah');
  assert.equal(formatHudWeatherLabel('rain'), 'Hujan');
  assert.equal(formatHudWeatherLabel('snow'), 'Salju');

  assert.equal(formatHudClock(0), '00.00');
  assert.equal(formatHudClock(7.5), '07.30');
  assert.equal(formatHudClock(13.75), '13.45');
  assert.equal(formatHudClock(23.99), '23.59');
  assert.equal(formatHudClock(24), '00.00');
  assert.equal(formatHudClock(-1), '23.00');
  assert.equal(formatHudClock(Number.NaN), '00.00');
  assert.equal(getHudMinuteOfDay(7.5), 450);
  assert.equal(getHudMinuteOfDay(23.999), 1439);

  assert.equal(getCalendarDate(1).dayName, 'Senin');
  assert.equal(getCalendarDate(2).dayName, 'Selasa');
});

test('chip Jam & Cuaca HUD hanya menulis DOM saat menit, cuaca, atau hari berubah', () => {
  const { host, st, chip, timeEl, icoEl, dayEl } = makeHost();

  updateHUD(host);
  assert.equal(timeEl.textContent, '07.30');
  assert.equal(icoEl.textContent, '☀️');
  assert.equal(icoEl.getAttribute('aria-label'), 'Cerah');
  assert.equal(dayEl.textContent, 'Senin');
  assert.equal(chip.dataset.weather, 'sunny');
  assert.match(chip.title, /Senin, Hari 1/);

  const base = { time: timeEl.writes, ico: icoEl.writes, day: dayEl.writes };
  updateHUD(host);
  updateHUD(host);
  assert.deepEqual(
    { time: timeEl.writes, ico: icoEl.writes, day: dayEl.writes },
    base,
    'tanpa perubahan menit/cuaca/hari, chip tidak boleh menulis ulang DOM'
  );

  // Geser waktu < 1 menit in-game: teks chip tetap.
  st.timeOfDay = 7.5 + 0.002;
  updateHUD(host);
  assert.equal(timeEl.writes, base.time);

  // Menit in-game berubah: hanya teks jam yang diperbarui.
  st.timeOfDay = 8.25;
  updateHUD(host);
  assert.equal(timeEl.textContent, '08.15');
  assert.equal(timeEl.writes, base.time + 1);
  assert.equal(icoEl.writes, base.ico);
  assert.equal(dayEl.writes, base.day);

  // Cuaca berubah: ikon + label cuaca diperbarui, jam & hari tetap.
  st.weather = 'rain';
  updateHUD(host);
  assert.equal(icoEl.textContent, '🌧️');
  assert.equal(icoEl.getAttribute('aria-label'), 'Hujan');
  assert.equal(chip.dataset.weather, 'rain');
  assert.equal(timeEl.writes, base.time + 1);
  assert.equal(dayEl.writes, base.day);

  st.weather = 'snow';
  updateHUD(host);
  assert.equal(icoEl.textContent, '❄️');
  assert.equal(chip.dataset.weather, 'snow');

  // Ganti hari: nama hari ikut berganti, jam & ikon cuaca tidak ditulis ulang.
  const beforeDay = { time: timeEl.writes, ico: icoEl.writes };
  st.day = 2;
  updateHUD(host);
  assert.equal(dayEl.textContent, getCalendarDate(2).dayName);
  assert.equal(dayEl.writes, base.day + 1);
  assert.match(chip.title, /Selasa, Hari 2/);
  assert.deepEqual({ time: timeEl.writes, ico: icoEl.writes }, beforeDay);
});
