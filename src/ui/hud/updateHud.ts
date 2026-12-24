import { activePin } from '../../game/core/questAgenda.ts';
// Pembaruan HUD utama: uang, hari, jam, fase hari, rating/level, energi, badge
// HP Juragan, banner objektif pintar, dan pill peringatan interaktif. Dipindah
// dari `main.ts` supaya HUD punya modul sendiri; teks & cache-nya tidak diubah.

import type { GameState } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { describeJuraganLevel } from '../../game/core/progression.ts';
import { computeLevelXpProgress } from '../../game/core/levelProgress.ts';
import { isChapterReadyToClaim } from '../../game/core/missionProgress.ts';
import { nextEndgameGoalLabel } from '../../game/core/endgameGoals.ts';
import { computeObjectiveHint } from '../../game/core/objectiveHint.ts';
import { canSleepNow, NORMAL_SLEEP_HOUR, SLEEP_CUTOFF_MORNING_HOUR } from '../../game/core/sleepRules.ts';
import { computeHudAlerts } from '../../game/economy/roomRent.ts';
import { formatSeasonBadge, getSeasonForDay } from '../../game/core/seasons.ts';
import { computePhoneBadgeCount } from '../../game/core/phoneBadge.ts';
import {
  getActiveChapter,
  getCurrentPlayerLevel,
  MAX_STORY_LEVEL,
} from '../../story/story.ts';
import { getBagStatus } from '../../game/sideZone/bagRules.ts';
import { getCalendarDate } from '../phone/calendarTab.ts';
import { sfx } from '../../audio/index.ts';

export type HudZoneId = 'kos' | 'left_lot' | 'market';
export type HudBagVisualState = 'ok' | 'warn' | 'full';

export function formatHudZoneBadge(zone: HudZoneId): string {
  if (zone === 'left_lot') return '🌿 Kebun & Danau';
  if (zone === 'market') return '🏪 Pasar RT 04';
  return '📍 KosKita';
}

export function computeHudBagDisplay(state: GameState): {
  text: string;
  visualState: HudBagVisualState;
  used: number;
  capacity: number;
} {
  const bag = getBagStatus(state);
  const ratio = bag.capacity > 0 ? bag.used / bag.capacity : 0;
  const visualState: HudBagVisualState = bag.isFull ? 'full' : ratio >= 0.8 ? 'warn' : 'ok';
  return {
    text: `${bag.used}/${bag.capacity}`,
    visualState,
    used: bag.used,
    capacity: bag.capacity,
  };
}

export const MAX_VISIBLE_HUD_ALERTS = 3;

export type HudWeatherKind = 'sunny' | 'rain' | 'snow';

/** Jenis cuaca untuk chip Jam & Cuaca HUD (default cerah bila data cuaca belum ada). */
export function getHudWeatherKind(weather: GameState['weather']): HudWeatherKind {
  if (weather === 'rain') return 'rain';
  if (weather === 'snow') return 'snow';
  return 'sunny';
}

/** Ikon cuaca chip HUD: cerah, hujan, atau salju. */
export function formatHudWeatherIcon(kind: HudWeatherKind): string {
  if (kind === 'rain') return '🌧️';
  if (kind === 'snow') return '❄️';
  return '☀️';
}

/** Label cuaca chip HUD: Cerah, Hujan, atau Salju. */
export function formatHudWeatherLabel(kind: HudWeatherKind): string {
  if (kind === 'rain') return 'Hujan';
  if (kind === 'snow') return 'Salju';
  return 'Cerah';
}

/** Menit in-game 0..1439 dari timeOfDay (0..24) untuk deteksi perubahan per menit. */
export function getHudMinuteOfDay(timeOfDay: number): number {
  const safeHour = Number.isFinite(timeOfDay) ? timeOfDay : 0;
  return Math.floor((((safeHour % 24) + 24) % 24) * 60);
}

/** Format jam in-game 0–24 dua digit (mis. 07.30) untuk HUD & chip Jam & Cuaca. */
export function formatHudClock(timeOfDay: number): string {
  const totalMinutes = getHudMinuteOfDay(timeOfDay);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${hh < 10 ? '0' : ''}${hh}.${mm < 10 ? '0' : ''}${mm}`;
}

export function capHudAlertPills(
  pills: readonly string[],
  maxVisible = MAX_VISIBLE_HUD_ALERTS
): { visible: string[]; overflowCount: number } {
  const limit = Math.max(1, Math.floor(maxVisible));
  if (pills.length <= limit) {
    return { visible: [...pills], overflowCount: 0 };
  }
  return {
    visible: pills.slice(0, limit),
    overflowCount: pills.length - limit,
  };
}

/** Label pill HUD untuk tagihan yang mendekati jatuh tempo (H-1/H-2). */
export function formatHudUpcomingDueLabel(count: number, days: number): string {
  const safeCount = Math.max(0, Math.floor(count));
  const safeDays = Math.max(1, Math.ceil(days));
  return `⏳ ${safeCount} Tagihan H-${safeDays}`;
}

/** Ringkasan jumlah kamar terisi vs total kamar untuk pill HUD. */
export interface HudRoomsSummary {
  occupied: number;
  total: number;
  text: string;
  ariaLabel: string;
}

/** Hitung ringkasan kamar terisi/total (murni, tanpa DOM). */
export function computeHudRoomsSummary(state: Pick<GameState, 'rooms'>): HudRoomsSummary {
  const total = state.rooms.length;
  let occupied = 0;
  for (const r of state.rooms) {
    if (r.tenant) occupied += 1;
  }
  return {
    occupied,
    total,
    text: `${occupied}/${total}`,
    ariaLabel: `Kamar terisi ${occupied} dari ${total} — ketuk untuk buka Kamar Kos`,
  };
}

/** Elemen DOM HUD yang dipegang main. */
export interface HudElements {
  money: HTMLElement;
  day: HTMLElement;
  season?: HTMLElement | null;
  clock: HTMLElement;
  phase: HTMLElement;
  rating: HTMLElement;
  energyFill: HTMLElement | null;
  phoneBadge: HTMLElement | null;
  /** Banner objektif (dipakai untuk kelas "siap" saat bab tuntas). */
  objective: HTMLElement | null;
  obj: HTMLElement;
  sleepBtn: HTMLElement | null;
  alerts: HTMLElement | null;
  zoneBadge?: HTMLElement | null;
  bagBtn?: HTMLElement | null;
  bagVal?: HTMLElement | null;
  /** Chip kecil Jam & Cuaca di HUD atas (jam, ikon cuaca, & nama hari). */
  weatherChip?: HTMLElement | null;
  weatherTime?: HTMLElement | null;
  weatherIco?: HTMLElement | null;
  weatherDay?: HTMLElement | null;
  /** Pill jumlah kamar terisi/total di HUD (UX-20). */
  roomsPill?: HTMLElement | null;
  roomsVal?: HTMLElement | null;
  /** Bar progres level/XP di kartu reputasi (UX-23). */
  xpBar?: HTMLElement | null;
  xpFill?: HTMLElement | null;
  xpVal?: HTMLElement | null;
  /** Nama Juragan di kartu profil kiri atas. */
  profileName?: HTMLElement | null;
  /** Nilai level terpisah di kartu profil kiri atas (rating di kanan atas). */
  levelVal?: HTMLElement | null;
}

/** Nilai HUD terakhir yang sudah ditulis, supaya tidak menulis DOM tiap frame. */
export interface HudCache {
  money: string;
  day: string;
  season?: string;
  clock: string;
  phase: string;
  rating: string;
  energy: number;
  notif: number;
  obj: string;
  alertsKey: string;
  chapReady: boolean;
  sleepRemind: boolean;
  lastMoney: number | null;
  lastRating: number | null;
  lastLevel: number | null;
  zone?: string;
  bagText?: string;
  bagState?: string;
  lowEnergyWarned?: boolean;
  alertsExpanded?: boolean;
  /** Menit in-game terakhir (0..1439) untuk jam HUD & chip Jam & Cuaca. */
  clockMinute?: number;
  weatherMinute?: number;
  weatherKind?: string;
  weatherDayNum?: number;
  /** Teks terakhir pill kamar terisi (UX-20). */
  roomsText?: string;
  /** Kunci terakhir bar progres level/XP (UX-23). */
  xpKey?: string;
  /** Nama Juragan terakhir di kartu profil. */
  profileName?: string;
}

const MAX_HUD_FLOAT_DELTAS = 6;
const hudFloatTimers = new WeakMap<Element, number>();

function removeHudFloatDelta(el: Element): void {
  const tid = hudFloatTimers.get(el);
  if (tid !== undefined) window.clearTimeout(tid);
  hudFloatTimers.delete(el);
  el.remove();
}

/** Spawn a lightweight CSS-animated floating delta pill anchored beneath a HUD stat element. */
function spawnHudFloatDelta(anchor: HTMLElement, text: string, tone: 'gain' | 'loss' | 'star-gain' | 'star-loss'): void {
  if (typeof document === 'undefined' || !anchor.isConnected) return;
  const rect = anchor.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return;
  const existing = document.querySelectorAll('.hud-float-delta');
  if (existing.length >= MAX_HUD_FLOAT_DELTAS) {
    for (let i = 0; i < existing.length - MAX_HUD_FLOAT_DELTAS + 1; i++) {
      removeHudFloatDelta(existing[i]);
    }
  }
  const el = document.createElement('div');
  el.className = `hud-float-delta hud-float-${tone}`;
  el.textContent = text;
  el.style.left = `${Math.round(rect.left + rect.width * 0.5)}px`;
  el.style.top = `${Math.round(rect.bottom + 4)}px`;
  document.body.appendChild(el);
  const cleanup = () => removeHudFloatDelta(el);
  el.addEventListener('animationend', cleanup, { once: true });
  hudFloatTimers.set(el, window.setTimeout(cleanup, 1450));
}

/** Denyut singkat pada saldo saat uang berubah (dilewati bila reduced-motion). */
function pulseMoneyBalance(anchor: HTMLElement, tone: 'gain' | 'loss'): void {
  if (typeof document === 'undefined' || document.body.classList.contains('reduce-motion')) return;
  anchor.classList.remove('hud-money-pulse-gain', 'hud-money-pulse-loss');
  void anchor.offsetWidth;
  anchor.classList.add(tone === 'gain' ? 'hud-money-pulse-gain' : 'hud-money-pulse-loss');
  anchor.addEventListener(
    'animationend',
    () => anchor.classList.remove('hud-money-pulse-gain', 'hud-money-pulse-loss'),
    { once: true }
  );
}

/** Bagian `JuraganKosGame` yang dipakai HUD. */
export interface HudUpdateHost {
  currentState(): GameState;
  /** Zona aktif pemain (KosKita / Lahan Usaha / Pasar RT 04). */
  activeZone?: () => HudZoneId;
  /** Bar "melayani pelanggan" Laundry di HUD. */
  updateLaundryServeBar(): void;
  elements: HudElements;
  cache: HudCache;
  openPhone(tab: 'home' | 'wa' | 'billing' | 'staf' | 'peta'): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
}

/** Level & jabatan Juragan saat ini (dipakai badge rating). */
function getJuraganLevel(state: GameState) {
  return describeJuraganLevel(getActiveChapter(state), getCurrentPlayerLevel(state), MAX_STORY_LEVEL);
}

/** Segarkan semua angka & banner HUD (hanya yang berubah). */
export function updateHUD(host: HudUpdateHost): void {
  host.updateLaundryServeBar();
  const st = host.currentState();
  const els = host.elements;
  const cache = host.cache;

  updateHudStats(host);
  updateHudWeatherChip(host);
  updateHudRoomsPill(host);
  updateHudXpBar(host);
  updateHudPhoneBadge(host);
  updateHudObjectiveBanner(host);
  updateHudAlertPills(host);
}

function updateHudStats(host: HudUpdateHost): void {
  const st = host.currentState();
  const els = host.elements;
  const cache = host.cache;
  const profileName = (st.player?.name || 'Juragan').trim() || 'Juragan';
  if (profileName !== cache.profileName) {
    cache.profileName = profileName;
    if (els.profileName) els.profileName.textContent = profileName;
  }
  const moneyStr = formatRupiah(st.money);
  if (moneyStr !== cache.money) {
    const prevMoney = cache.lastMoney;
    cache.money = moneyStr;
    cache.lastMoney = st.money;
    els.money.textContent = moneyStr;
    if (prevMoney !== null) {
      const diff = Math.round(st.money - prevMoney);
      if (diff !== 0) {
        const prefix = diff > 0 ? '+' : '-';
        spawnHudFloatDelta(els.money, `${prefix}${formatRupiah(Math.abs(diff))}`, diff > 0 ? 'gain' : 'loss');
        pulseMoneyBalance(els.money, diff > 0 ? 'gain' : 'loss');
      }
    }
  } else if (cache.lastMoney === null) {
    cache.lastMoney = st.money;
  }
  const dayStr = `Hari ${st.day}`;
  if (dayStr !== cache.day) {
    cache.day = dayStr;
    els.day.textContent = dayStr;
  }
  if (els.season) {
    const seasonMeta = getSeasonForDay(st.day);
    const seasonStr = formatSeasonBadge(seasonMeta);
    if (seasonStr !== cache.season) {
      cache.season = seasonStr;
      els.season.textContent = seasonStr;
      els.season.dataset.season = seasonMeta.id;
      els.season.title = `${seasonMeta.label} — Hari ke-${seasonMeta.dayInSeason} dari 10`;
    }
  }
  const minuteOfDay = getHudMinuteOfDay(st.timeOfDay);
  if (minuteOfDay !== cache.clockMinute) {
    cache.clockMinute = minuteOfDay;
    const clockStr = formatHudClock(st.timeOfDay);
    cache.clock = clockStr;
    els.clock.textContent = clockStr;
  }

  const h = Math.floor(minuteOfDay / 60);
  let phase = 'Pagi';
  if (h >= 11 && h < 15) phase = 'Siang';
  else if (h >= 15 && h < 18) phase = 'Sore';
  else if (h >= 18 || h < 5) phase = 'Malam';
  if (phase !== cache.phase) {
    cache.phase = phase;
    els.phase.textContent = phase;
  }
  const lvl = getJuraganLevel(st);
  const levelStr = `Lv.${lvl.level}`;
  const ratingStr = `★ ${st.rating.toFixed(1)} / 5.0`;
  const statsKey = `${levelStr}|${ratingStr}`;
  if (statsKey !== cache.rating) {
    const prevRating = cache.lastRating;
    const prevLevel = cache.lastLevel;
    cache.rating = statsKey;
    cache.lastRating = st.rating;
    cache.lastLevel = lvl.level;
    if (els.levelVal) els.levelVal.textContent = levelStr;
    els.rating.textContent = ratingStr;
    if (prevLevel !== null && lvl.level > prevLevel) {
      const popTarget = els.levelVal ?? els.rating;
      spawnHudFloatDelta(popTarget, `Naik Lv.${lvl.level}!`, 'star-gain');
      popTarget.classList.remove('hud-level-pop');
      void popTarget.offsetWidth;
      popTarget.classList.add('hud-level-pop');
    } else if (prevRating !== null) {
      const rDiff = st.rating - prevRating;
      if (Math.abs(rDiff) >= 0.045) {
        const sign = rDiff > 0 ? '+' : '-';
        spawnHudFloatDelta(
          els.rating,
          `${sign}${Math.abs(rDiff).toFixed(1)}★`,
          rDiff > 0 ? 'star-gain' : 'star-loss'
        );
      }
    }
  } else if (cache.lastRating === null) {
    cache.lastRating = st.rating;
    cache.lastLevel = lvl.level;
  }
  const energyFill = els.energyFill;
  if (energyFill) {
    const en = Math.round(Math.max(0, Math.min(100, st.energy ?? 100)));
    if (en !== cache.energy) {
      cache.energy = en;
      energyFill.style.width = `${en}%`;
      energyFill.style.background =
        en <= 25 ? '#ef4444' : en <= 55 ? '#f59e0b' : 'linear-gradient(90deg, #f59e0b, #4ade80)';
      const barParent = energyFill.parentElement;
      if (en <= 20 && !cache.lowEnergyWarned) {
        cache.lowEnergyWarned = true;
        if (barParent) {
          barParent.classList.remove('energy-low-pulse');
          void barParent.offsetWidth;
          barParent.classList.add('energy-low-pulse');
        }
        host.toast('⚡ Energi tinggal sedikit (≤20%) — istirahat atau makan dulu ya!', 'warn');
      } else if (en > 35 && cache.lowEnergyWarned) {
        cache.lowEnergyWarned = false;
        barParent?.classList.remove('energy-low-pulse');
      }
    }
  }
  const zoneBadge = els.zoneBadge;
  if (zoneBadge && host.activeZone) {
    const zone = host.activeZone();
    if (zone !== cache.zone) {
      cache.zone = zone;
      zoneBadge.dataset.zone = zone;
      zoneBadge.textContent = formatHudZoneBadge(zone);
      // Info bisnis sekunder diringkas: badge zona hanya tampil di Lahan Kiri/Pasar.
      zoneBadge.classList.toggle('hidden', zone === 'kos');
    }
  }
  const bagBtn = els.bagBtn;
  const bagVal = els.bagVal;
  if (bagBtn || bagVal) {
    const bagDisplay = computeHudBagDisplay(st);
    if (bagDisplay.text !== cache.bagText) {
      cache.bagText = bagDisplay.text;
      if (bagVal) bagVal.textContent = bagDisplay.text;
      if (bagBtn) {
        bagBtn.title = `Buka Tas Panen & Ikan (${bagDisplay.text})`;
        bagBtn.setAttribute('aria-label', `Buka Tas Panen dan Ikan (${bagDisplay.used} dari ${bagDisplay.capacity})`);
      }
    }
    if (bagDisplay.visualState !== cache.bagState) {
      cache.bagState = bagDisplay.visualState;
      if (bagBtn) bagBtn.dataset.bagState = bagDisplay.visualState;
    }
  }
}

/** Chip kecil Jam & Cuaca di HUD atas: jam 0–24, ikon cuaca, & nama hari.
 *  Teks hanya ditulis ulang saat menit in-game, cuaca, atau hari berubah (nol alokasi per frame). */
function updateHudWeatherChip(host: HudUpdateHost): void {
  const st = host.currentState();
  const els = host.elements;
  const cache = host.cache;
  const chip = els.weatherChip;
  if (!chip) return;
  const minuteOfDay = getHudMinuteOfDay(st.timeOfDay);
  if (minuteOfDay !== cache.weatherMinute) {
    cache.weatherMinute = minuteOfDay;
    const timeEl = els.weatherTime;
    if (timeEl) timeEl.textContent = formatHudClock(st.timeOfDay);
  }
  const weatherKind = getHudWeatherKind(st.weather);
  if (weatherKind !== cache.weatherKind) {
    cache.weatherKind = weatherKind;
    const icoEl = els.weatherIco;
    if (icoEl) {
      icoEl.textContent = formatHudWeatherIcon(weatherKind);
      icoEl.setAttribute('aria-label', formatHudWeatherLabel(weatherKind));
    }
    chip.dataset.weather = weatherKind;
  }
  const dayNum = Math.max(1, Math.floor(Number.isFinite(st.day) ? st.day : 1));
  if (dayNum !== cache.weatherDayNum) {
    cache.weatherDayNum = dayNum;
    const cal = getCalendarDate(dayNum);
    const dayEl = els.weatherDay;
    if (dayEl) dayEl.textContent = cal.dayName;
    chip.title = `Jam & Cuaca: ${cal.dayName}, Hari ${dayNum}`;
  }
}

/** Pill kecil jumlah kamar terisi vs total kamar di HUD (UX-20). */
function updateHudRoomsPill(host: HudUpdateHost): void {
  const st = host.currentState();
  const els = host.elements;
  const cache = host.cache;
  const valEl = els.roomsVal;
  if (!valEl) return;
  const summary = computeHudRoomsSummary(st);
  if (summary.text === cache.roomsText) return;
  cache.roomsText = summary.text;
  valEl.textContent = summary.text;
  const pill = els.roomsPill;
  if (pill) {
    pill.setAttribute('aria-label', summary.ariaLabel);
    pill.title = summary.ariaLabel;
  }
}

/** Bar tipis progres level & XP di kartu reputasi HUD (UX-23). */
function updateHudXpBar(host: HudUpdateHost): void {
  const st = host.currentState();
  const els = host.elements;
  const cache = host.cache;
  const fill = els.xpFill;
  const val = els.xpVal;
  const bar = els.xpBar;
  if (!fill && !val && !bar) return;
  const p = computeLevelXpProgress(st);
  const key = `${p.level}|${p.xp}|${p.xpMax}|${p.percent}`;
  if (key === cache.xpKey) return;
  cache.xpKey = key;
  if (fill) fill.style.width = `${p.maxLevel ? 100 : p.percent}%`;
  if (val) val.textContent = p.label;
  if (bar) {
    bar.setAttribute('aria-valuemax', String(p.maxLevel ? 1 : p.xpMax));
    bar.setAttribute('aria-valuenow', String(p.maxLevel ? 1 : p.xp));
    // P4-16: penjelasan aturan XP ikut di tooltip/aria bar supaya sistemnya jelas.
    bar.setAttribute('aria-valuetext', p.explain);
    bar.title = p.explain;
  }
}

function updateHudPhoneBadge(host: HudUpdateHost): void {
  const st = host.currentState();
  const els = host.elements;
  const cache = host.cache;
  // Badge merah HP Juragan: penyewa baru, tagihan jatuh tempo, keluhan,
  // plus chat WA/prestasi yang belum terlihat sejak HP terakhir dibuka.
  const totalPhoneNotif = computePhoneBadgeCount(st);
  const badgeEl = els.phoneBadge;
  if (badgeEl && totalPhoneNotif !== cache.notif) {
    cache.notif = totalPhoneNotif;
    if (totalPhoneNotif > 0) {
      badgeEl.textContent = String(totalPhoneNotif);
      badgeEl.classList.remove('hidden');
    } else {
      badgeEl.classList.add('hidden');
    }
  }
}

function updateHudObjectiveBanner(host: HudUpdateHost): void {
  const st = host.currentState();
  const els = host.elements;
  const cache = host.cache;
  // Smart objective banner
  const activeTrash = st.trashSpots.filter((t) => t.active).length;
  const dueTenant = st.rooms.find(
    (r) => r.tenant && (r.tenant.rentStatus === 'due' || r.tenant.rentStatus === 'late')
  );
  const brokenLamp = st.rooms.find((r) => r.lampBroken);

  const activeChap = getActiveChapter(st);
  // P4-17: pakai kunci progres supaya centang level tidak "batal" saat kondisi misi berubah.
  const chapReady = activeChap ? isChapterReadyToClaim(st, activeChap) : false;
  const hudObjEl = els.objective;
  if (hudObjEl && chapReady !== cache.chapReady) {
    cache.chapReady = chapReady;
    hudObjEl.style.cursor = 'pointer';
    hudObjEl.classList.toggle('obj-ready', chapReady);
  }
  const canSleep = canSleepNow(st.timeOfDay, st.energy ?? 100, Boolean(st.testMode));
  const sleepRemind = st.timeOfDay >= NORMAL_SLEEP_HOUR || st.timeOfDay < SLEEP_CUTOFF_MORNING_HOUR;
  const sleepBtnEl = els.sleepBtn;
  if (sleepBtnEl) {
    sleepBtnEl.classList.toggle('sleep-locked', !canSleep);
    if (sleepRemind !== cache.sleepRemind) {
      cache.sleepRemind = sleepRemind;
      sleepBtnEl.classList.toggle('sleep-remind', sleepRemind);
    }
  }

  const readyArcRoom = st.rooms.find(
    (r) =>
      r.tenant &&
      r.tenant.storyArcId &&
      !r.tenant.storyArcDone &&
      !r.tenant.storyArcFailed &&
      (r.tenant.storyArcStep ?? 0) < 3 &&
      st.day >= (r.tenant.lastArcTriggerDay ?? 0) + 1
  );
  const day1Prefix =
    st.day === 1 && !st.testMode
      ? activeTrash > 0
        ? 'Panduan 1/3 · '
        : brokenLamp
          ? 'Panduan 2/3 · '
          : 'Panduan 3/3 · '
      : '';

  const pin = activePin(st);
  const nextObjText = pin ? '📌 ' + (host.activeZone && host.activeZone() !== 'kos' ? 'Kembali ke kos · ' : '') + pin.hint : computeObjectiveHint({
    state: st,
    activeChap,
    chapReady,
    dueTenant,
    brokenLamp,
    readyArcRoom,
    day1Prefix,
    activeTrash,
    endgameGoalLabel: nextEndgameGoalLabel(st),
  });
  if (nextObjText !== cache.obj) {
    cache.obj = nextObjText;
    els.obj.textContent = nextObjText;
    // Simpan teks lengkap di tooltip: di layar HP pendek kotak misi dipotong rapi (line-clamp).
    if (els.objective) els.objective.title = nextObjText;
  }
}

function updateHudAlertPills(host: HudUpdateHost): void {
  const st = host.currentState();
  const els = host.elements;
  const cache = host.cache;
  // Compact live alert pills below objective (zero DOM work unless state changes)
  const alertsEl = els.alerts;
  if (alertsEl) {
    const alerts = computeHudAlerts(st);
    const expanded = Boolean(cache.alertsExpanded);
    const renderKey = `${alerts.key}:${expanded ? 'exp' : 'col'}`;
    if (renderKey !== cache.alertsKey) {
      cache.alertsKey = renderKey;
      const pills: string[] = [];
      if (alerts.hasRival) {
        pills.push(`<button type="button" class="hud-alert-pill rival" data-alert-act="rival">😠 Rival di Gerbang</button>`);
      }
      if (alerts.hasProspective) {
        pills.push(`<button type="button" class="hud-alert-pill gate" data-alert-act="gate">🚪 Calon di Gerbang</button>`);
      }
      if (alerts.hasOjol) {
        pills.push(`<button type="button" class="hud-alert-pill ojol" data-alert-act="ojol">📦 Paket Ojol</button>`);
      }
      if (alerts.buDewiStatus === 'buy') {
        pills.push(`<button type="button" class="hud-alert-pill ojol" data-alert-act="budewi">🍢 Beli Titipan (&lt;21:30)</button>`);
      } else if (alerts.buDewiStatus === 'deliver') {
        pills.push(`<button type="button" class="hud-alert-pill ojol" data-alert-act="budewi">🍢 Antar Titipan (&lt;21:30)</button>`);
      } else if (alerts.buDewiStatus === 'wa') {
        pills.push(`<button type="button" class="hud-alert-pill ojol" data-alert-act="wa">🍢 Kabari Titipan WA</button>`);
      }
      if (alerts.complaintCount > 0) {
        pills.push(`<button type="button" class="hud-alert-pill complaint" data-alert-act="wa">🔧 ${alerts.complaintCount} Keluhan</button>`);
      }
      if (alerts.brokenLampCount > 0) {
        pills.push(`<button type="button" class="hud-alert-pill complaint" data-alert-act="lamp">💡 ${alerts.brokenLampCount} Lampu Rusak</button>`);
      }
      if (alerts.dueCount > 0) {
        pills.push(`<button type="button" class="hud-alert-pill due" data-alert-act="billing">💸 ${alerts.dueCount} Tagihan</button>`);
      }
      if (alerts.upcomingDueCount > 0) {
        const upcomingLabel = formatHudUpcomingDueLabel(alerts.upcomingDueCount, alerts.upcomingDueDays);
        pills.push(
          `<button type="button" class="hud-alert-pill due" data-alert-act="billing" title="Tagihan mendekati jatuh tempo — ketuk untuk buka Tagihan">${upcomingLabel}</button>`
        );
      }
      if (alerts.staffStrikeCount > 0) {
        pills.push(`<button type="button" class="hud-alert-pill rival" data-alert-act="staff_strike">⚠️ Staf Mogok</button>`);
      }
      if (alerts.laundryDoneCount > 0 || alerts.laundryWaitingCount > 0) {
        const laundryLabel =
          alerts.laundryDoneCount > 0 && alerts.laundryWaitingCount > 0
            ? `🧺 Laundry: ${alerts.laundryDoneCount} Siap · ${alerts.laundryWaitingCount} Antre`
            : alerts.laundryDoneCount > 0
              ? `🧺 ${alerts.laundryDoneCount} Cucian Siap`
              : `🧺 ${alerts.laundryWaitingCount} Antre Laundry`;
        pills.push(`<button type="button" class="hud-alert-pill laundry" data-alert-act="laundry">${laundryLabel}</button>`);
      }
      const capped = capHudAlertPills(pills, MAX_VISIBLE_HUD_ALERTS);
      if (capped.overflowCount === 0 && cache.alertsExpanded) {
        cache.alertsExpanded = false;
      }
      const renderedPills =
        capped.overflowCount > 0 && cache.alertsExpanded ? [...pills] : [...capped.visible];
      if (capped.overflowCount > 0) {
        renderedPills.push(
          cache.alertsExpanded
            ? `<button type="button" class="hud-alert-pill overflow" data-alert-act="more" title="Ringkas daftar pengingat">Ringkas ▲</button>`
            : `<button type="button" class="hud-alert-pill overflow" data-alert-act="more" title="Tampilkan semua pengingat aktif">+${capped.overflowCount} lainnya</button>`
        );
      }
      alertsEl.innerHTML = renderedPills.join('');
      alertsEl.querySelectorAll<HTMLButtonElement>('[data-alert-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sfx.playClick();
          const act = btn.dataset.alertAct;
          if (act === 'more') {
            cache.alertsExpanded = !cache.alertsExpanded;
            updateHUD(host);
            return;
          }
          if (act === 'wa') host.openPhone('wa');
          else if (act === 'lamp') {
            const live = host.currentState();
            const brokenIds = live.rooms.filter((r) => r.lampBroken).map((r) => `Kamar ${r.id}`);
            host.toast(
              brokenIds.length > 0
                ? `Lampu rusak di ${brokenIds.join(', ')} — masuk kamar & ketuk saklar lampu di dinding untuk perbaiki!`
                : 'Semua lampu kamar sudah menyala normal.'
            );
          } else if (act === 'billing') host.openPhone('billing');
          else if (act === 'staff_strike') {
            host.openPhone('staf');
            host.toast('Staf sedang mogok karena gaji tertunggak — lunasi di menu Staf HP!', 'warn');
          } else if (act === 'laundry') {
            const liveAlerts = computeHudAlerts(host.currentState());
            const parts: string[] = [];
            if (liveAlerts.laundryDoneCount > 0) parts.push(`${liveAlerts.laundryDoneCount} mesin cuci selesai`);
            if (liveAlerts.laundryWaitingCount > 0) parts.push(`${liveAlerts.laundryWaitingCount} pelanggan menunggu`);
            host.toast(
              parts.length > 0
                ? `Kios Laundry KosKita: ${parts.join(' & ')} — kembali ke kios Laundry untuk ambil/layani!`
                : 'Semua cucian & antrean Laundry sedang beres.'
            );
          }
          else if (act === 'gate') host.toast('Calon anak kos sedang menunggu di depan gerbang kos!');
          else if (act === 'rival')
            host.toast('Juragan Somad (Rival Kos Melati) menunggu di depan gerbang — dekati untuk bicara!');
          else if (act === 'ojol') host.toast('Kurir Ojol sedang menunggu di depan gerbang — ambil paketnya!');
          else if (act === 'budewi') {
            const live = host.currentState();
            const bd = live.buDewiOrder;
            if (bd) {
              const rmId = live.rooms[bd.roomIndex]?.id ?? bd.roomIndex + 101;
              host.toast(
                !bd.pickedUp
                  ? `Pengingat: ${bd.tenantName} (Kamar ${rmId}) titip ${bd.itemLabel} di Warung Bu Dewi seberang — beli & antar sebelum jam tidur (21:30)!`
                  : `Pengingat: Antar bungkusan ${bd.itemLabel} ke ${bd.tenantName} (Kamar ${rmId}) sebelum jam tidur (21:30)!`
              );
            }
          }
        });
      });
    }
  }
}

