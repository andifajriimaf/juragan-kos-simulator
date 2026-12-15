// Pembaruan HUD utama: uang, hari, jam, fase hari, rating/level, energi, badge
// HP Juragan, banner objektif pintar, dan pill peringatan interaktif. Dipindah
// dari `main.ts` supaya HUD punya modul sendiri; teks & cache-nya tidak diubah.

import type { GameState } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { describeJuraganLevel } from '../../game/core/progression.ts';
import { computeObjectiveHint } from '../../game/core/objectiveHint.ts';
import { computeHudAlerts } from '../../game/economy/roomRent.ts';
import { formatSeasonBadge, getSeasonForDay } from '../../game/core/seasons.ts';
import { ACHIEVEMENTS } from '../../story/achievements.ts';
import {
  ensureStoryProgress,
  getActiveChapter,
  getCurrentPlayerLevel,
  MAX_STORY_LEVEL,
} from '../../story/story.ts';
import { sfx } from '../../audio/index.ts';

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
}

/** Spawn a lightweight CSS-animated floating delta pill anchored beneath a HUD stat element. */
function spawnHudFloatDelta(anchor: HTMLElement, text: string, tone: 'gain' | 'loss' | 'star-gain' | 'star-loss'): void {
  if (typeof document === 'undefined' || !anchor.isConnected) return;
  const rect = anchor.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return;
  const el = document.createElement('div');
  el.className = `hud-float-delta hud-float-${tone}`;
  el.textContent = text;
  el.style.left = `${Math.round(rect.left + rect.width * 0.5)}px`;
  el.style.top = `${Math.round(rect.bottom + 4)}px`;
  document.body.appendChild(el);
  const cleanup = () => {
    if (el.parentNode) el.parentNode.removeChild(el);
  };
  el.addEventListener('animationend', cleanup, { once: true });
  window.setTimeout(cleanup, 1450);
}

/** Bagian `JuraganKosGame` yang dipakai HUD. */
export interface HudUpdateHost {
  currentState(): GameState;
  /** Bar "melayani pelanggan" Laundry di HUD. */
  updateLaundryServeBar(): void;
  elements: HudElements;
  cache: HudCache;
  openPhone(tab: 'wa' | 'billing' | 'staf'): void;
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
  updateHudPhoneBadge(host);
  updateHudObjectiveBanner(host);
  updateHudAlertPills(host);
}

function updateHudStats(host: HudUpdateHost): void {
  const st = host.currentState();
  const els = host.elements;
  const cache = host.cache;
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
  const h = Math.floor(st.timeOfDay) % 24;
  const m = Math.floor((st.timeOfDay % 1) * 60);
  const clockStr = `${String(h).padStart(2, '0')}.${String(m).padStart(2, '0')}`;
  if (clockStr !== cache.clock) {
    cache.clock = clockStr;
    els.clock.textContent = clockStr;
  }

  let phase = 'Pagi';
  if (h >= 11 && h < 15) phase = 'Siang';
  else if (h >= 15 && h < 18) phase = 'Sore';
  else if (h >= 18 || h < 5) phase = 'Malam';
  if (phase !== cache.phase) {
    cache.phase = phase;
    els.phase.textContent = phase;
  }
  const lvl = getJuraganLevel(st);
  const ratingStr = `Lv.${lvl.level} · ★ ${st.rating.toFixed(1)}`;
  if (ratingStr !== cache.rating) {
    const prevRating = cache.lastRating;
    const prevLevel = cache.lastLevel;
    cache.rating = ratingStr;
    cache.lastRating = st.rating;
    cache.lastLevel = lvl.level;
    els.rating.textContent = ratingStr;
    if (prevLevel !== null && lvl.level > prevLevel) {
      spawnHudFloatDelta(els.rating, `Naik Lv.${lvl.level}!`, 'star-gain');
      els.rating.classList.remove('hud-level-pop');
      void els.rating.offsetWidth;
      els.rating.classList.add('hud-level-pop');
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
    }
  }
}

function updateHudPhoneBadge(host: HudUpdateHost): void {
  const st = host.currentState();
  const els = host.elements;
  const cache = host.cache;
  // Update HP Juragan badge (unread WhatsApp + claimable Achievements!)
  const unreadWa = (st.whatsappMessages || []).filter((msg) => !msg.read).length;
  const spBadge = ensureStoryProgress(st);
  const claimedAchSet = new Set(spBadge.claimedAchievements || []);
  const claimableAch = ACHIEVEMENTS.filter((a) => !claimedAchSet.has(a.id) && a.isUnlocked(st)).length;
  const totalPhoneNotif = unreadWa + claimableAch;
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
  const chapReady = activeChap ? activeChap.isComplete(st) : false;
  const hudObjEl = els.objective;
  if (hudObjEl && chapReady !== cache.chapReady) {
    cache.chapReady = chapReady;
    hudObjEl.style.cursor = 'pointer';
    hudObjEl.classList.toggle('obj-ready', chapReady);
  }
  const canSleepNow =
    st.timeOfDay >= 21 || st.timeOfDay < 5 || (st.energy ?? 100) <= 0 || Boolean(st.testMode);
  const sleepRemind = st.timeOfDay >= 21 || st.timeOfDay < 5;
  const sleepBtnEl = els.sleepBtn;
  if (sleepBtnEl) {
    sleepBtnEl.classList.toggle('sleep-locked', !canSleepNow);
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

  const nextObjText = computeObjectiveHint({
    state: st,
    activeChap,
    chapReady,
    dueTenant,
    brokenLamp,
    readyArcRoom,
    day1Prefix,
    activeTrash,
  });
  if (nextObjText !== cache.obj) {
    cache.obj = nextObjText;
    els.obj.textContent = nextObjText;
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
    if (alerts.key !== cache.alertsKey) {
      cache.alertsKey = alerts.key;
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
      if (alerts.staffStrikeCount > 0) {
        pills.push(`<button type="button" class="hud-alert-pill rival" data-alert-act="staff_strike">⚠️ Staf Mogok</button>`);
      }
      alertsEl.innerHTML = pills.join('');
      alertsEl.querySelectorAll<HTMLButtonElement>('[data-alert-act]').forEach((btn) => {
        btn.addEventListener('click', () => {
          sfx.playClick();
          const act = btn.dataset.alertAct;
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

