import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createInitialState } from '../src/game/save/saveState.ts';
import {
  updateHUD,
  type HudCache,
  type HudElements,
  type HudUpdateHost,
  type HudZoneId,
} from '../src/ui/hud/updateHud.ts';

class FakeEl {
  public readonly textHistory: string[] = [];
  public readonly style: { width: string } = { width: '' };
  public readonly dataset: Record<string, string> = {};
  public readonly attrs = new Map<string, string>();
  public readonly classes = new Set<string>();
  public title = '';
  private text = '';

  public readonly classList = {
    add: (...names: string[]) => {
      for (const n of names) this.classes.add(n);
    },
    remove: (...names: string[]) => {
      for (const n of names) this.classes.delete(n);
    },
    toggle: (name: string, force?: boolean) => {
      const on = force === undefined ? !this.classes.has(name) : force;
      if (on) this.classes.add(name);
      else this.classes.delete(name);
      return on;
    },
    contains: (name: string) => this.classes.has(name),
  };

  public get textContent(): string {
    return this.text;
  }

  public set textContent(value: string) {
    this.text = value;
    this.textHistory.push(value);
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
  let zone: HudZoneId = 'kos';
  const profileName = new FakeEl();
  const levelVal = new FakeEl();
  const rating = new FakeEl();
  const zoneBadge = new FakeEl();
  const elements: HudElements = {
    money: asEl(new FakeEl()),
    day: asEl(new FakeEl()),
    season: null,
    clock: asEl(new FakeEl()),
    phase: asEl(new FakeEl()),
    rating: asEl(rating),
    energyFill: null,
    phoneBadge: null,
    objective: null,
    obj: asEl(new FakeEl()),
    alerts: null,
    zoneBadge: asEl(zoneBadge),
    bagBtn: null,
    bagVal: null,
    profileName: asEl(profileName),
    levelVal: asEl(levelVal),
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
    lastMoney: null,
    lastRating: null,
    lastLevel: null,
  };
  const host: HudUpdateHost = {
    currentState: () => st,
    activeZone: () => zone,
    updateLaundryServeBar: () => {},
    elements,
    cache,
    openPhone: () => {},
    toast: () => {},
  };
  return { host, st, profileName, levelVal, rating, zoneBadge, setZone: (z: HudZoneId) => { zone = z; } };
}

test('index.html: jam/hari/cuaca di tengah atas, profil kiri atas, rating & kamar kanan atas, alert kanan tengah', () => {
  const html = readFileSync(resolve('index.html'), 'utf8');
  const topbar = html.match(/<header id="hud-topbar">[\s\S]*?<\/header>/);
  assert.ok(topbar, 'header HUD topbar harus ada');
  const header = topbar[0];

  // Panel tengah atas menggabungkan jam + chip cuaca (tanpa duplikasi jam/hari terlihat).
  assert.match(header, /<div class="hud-center">[\s\S]*id="hud-clock-card"[\s\S]*id="hud-weather-chip"/);
  // Kiri atas: kartu profil berisi nama & level/XP/energi (bukan rating).
  assert.match(header, /<div class="hud-left">[\s\S]*id="hud-profile-name"[\s\S]*id="hud-level-val"/);
  assert.doesNotMatch(header.match(/<div class="hud-left">[\s\S]*?<\/div>\s*<\/div>/)?.[0] ?? '', /id="hud-rating-val"/);
  // Kanan atas: saldo, rating, jumlah kamar.
  const right = header.match(/<div class="hud-right">[\s\S]*<\/header>/)?.[0] ?? '';
  assert.match(right, /id="hud-rooms-pill"/);
  assert.match(right, /id="hud-rating-chip"[\s\S]*id="hud-rating-val"/);
  assert.match(right, /id="hud-money-val"/);

  // Notifikasi penting pindah ke kolom kanan tengah, bukan lagi di panel kiri.
  assert.match(html, /id="hud-right-stack"[\s\S]*id="hud-alerts"/);
  const leftStack = html.match(
    /<div id="hud-left-stack">[\s\S]*?<\/div>\s*(?:<!--[\s\S]*?-->\s*)?<div id="hud-right-stack">/
  );
  assert.ok(leftStack);
  assert.doesNotMatch(leftStack[0], /id="hud-alerts"/);

  // Info objek target untuk HP + tombol Lari tetap kiri bawah.
  assert.ok(html.includes('id="hud-target-info"'));
  assert.match(html, /id="touch-sprint-btn"[^>]*>🏃 Lari</);
});

test('style.css: layout tengah atas, alert kanan tengah, target tengah bawah, info bisnis diringkas', () => {
  const css = readFileSync(resolve('src/style.css'), 'utf8');
  assert.match(css, /#hud-topbar\s*\{[\s\S]*?display:\s*grid;[\s\S]*?grid-template-columns:\s*1fr auto 1fr/);
  assert.match(css, /#hud-right-stack\s*\{[\s\S]*?right:\s*max\(12px,\s*env\(safe-area-inset-right\)\)/);
  assert.match(css, /\.hud-target-info\s*\{[\s\S]*?left:\s*50%/);
  assert.match(css, /#btn-hud-bag\[data-bag-state="ok"\]\s+#hud-bag-val\s*\{\s*display:\s*none/);
});

test('rating & saldo satu kartu; strip misi dan notifikasi mulai di bawah tinggi topbar sebenarnya', () => {
  const html = readFileSync(resolve('index.html'), 'utf8');
  const right = html.match(/<div class="hud-right">[\s\S]*<\/header>/)?.[0] ?? '';
  // Saldo di atas rating, pintasan kamar tetap tombol terpisah.
  assert.match(right, /id="hud-rating-chip"[\s\S]*id="hud-money-val"[\s\S]*id="hud-rating-val"[\s\S]*<button[^>]*id="hud-rooms-pill"/);
  assert.match(right, /id="hud-rating-chip"[^>]*class="[^"]*hud-stat-stack/);
  assert.match(right, /class="money-block hud-stat-row hud-stat-money"/);
  // Saldo tidak lagi berdiri sebagai kartu terpisah di kolom kanan.
  const separateMoney = /<\/div>\s*<div class="money-block">/.test(right);
  assert.equal(separateMoney, false);

  const css = readFileSync(resolve('src/style.css'), 'utf8');
  // Strip misi & kolom notifikasi memakai tinggi topbar hasil ukur, bukan angka tetap.
  assert.match(css, /#hud-left-stack\s*\{[\s\S]*?top:\s*calc\([^;]*var\(--hud-topbar-h/);
  assert.match(css, /#toast-container\s*\{[\s\S]*?top:\s*calc\([^;]*var\(--hud-topbar-h/);
  // Baris saldo di dalam kartu tidak lagi membawa bingkai/latar sendiri.
  assert.match(css, /#hud-rating-chip \.money-block\s*\{[\s\S]*?background:\s*none/);
});

test('updateHUD: profil & level dipisah dari rating; badge zona hanya tampil di luar KosKita', () => {
  const { host, st, profileName, levelVal, rating, zoneBadge, setZone } = makeHost();
  updateHUD(host);
  assert.equal(profileName.textContent, 'Pria');
  assert.equal(levelVal.textContent, 'Lv.1');
  assert.equal(rating.textContent, '⭐ 2.0/5');
  assert.equal(zoneBadge.classes.has('hidden'), true, 'badge zona disembunyikan di KosKita');

  // Nama Juragan berubah → hanya nama yang ditulis ulang.
  const beforeLevel = levelVal.textHistory.length;
  st.player.name = 'Andi';
  updateHUD(host);
  assert.equal(profileName.textContent, 'Andi');
  assert.equal(levelVal.textHistory.length, beforeLevel);

  // Keluar ke Lahan Kiri → badge zona muncul lagi.
  setZone('left_lot');
  updateHUD(host);
  assert.equal(zoneBadge.classes.has('hidden'), false);
  assert.equal(zoneBadge.dataset.zone, 'left_lot');

  // Kembali ke KosKita → badge zona disembunyikan lagi.
  setZone('kos');
  updateHUD(host);
  assert.equal(zoneBadge.classes.has('hidden'), true);
});

test('potret HUD mengikuti karakter meski nama tidak berubah', () => {
  const { host, st, profileName } = makeHost();
  st.player.gender = 'male';
  st.player.useIbuKosModel = false;
  updateHUD(host);
  assert.equal(profileName.dataset.portrait, 'bapak');
  st.player.gender = 'female';
  updateHUD(host);
  assert.equal(profileName.dataset.portrait, 'ibu');
});
