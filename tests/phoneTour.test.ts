import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  isPhoneTourActive,
  markPhoneTourDismissed,
  PHONE_TOUR_SEEN_KEY,
  resetPhoneTourSessionForTests,
} from '../src/ui/phone/homeTab.ts';

test('isPhoneTourActive: aktif jika belum pernah dilihat atau dibuka ulang manual', () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => {
      store.delete(k);
    },
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
  try {
    resetPhoneTourSessionForTests();
    (globalThis as { localStorage?: Storage }).localStorage = mockStorage;
    // Belum pernah dilihat -> aktif walau showPhoneGuide=false.
    assert.equal(isPhoneTourActive(false), true);
    // Sudah ditandai selesai -> nonaktif saat showPhoneGuide=false.
    markPhoneTourDismissed();
    assert.equal(mockStorage.getItem(PHONE_TOUR_SEEN_KEY), '1');
    assert.equal(isPhoneTourActive(false), false);
    // Reset save (localStorage dibersihkan) -> panduan aktif lagi otomatis.
    mockStorage.removeItem(PHONE_TOUR_SEEN_KEY);
    assert.equal(isPhoneTourActive(false), true);
    // Dibuka ulang lewat tombol Panduan -> tetap aktif.
    markPhoneTourDismissed();
    assert.equal(isPhoneTourActive(true), true);
  } finally {
    resetPhoneTourSessionForTests();
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
  }
});

test('markPhoneTourDismissed: tetap membuka kunci meski localStorage.setItem melempar error', () => {
  const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
  const throwingStorage: Storage = {
    length: 0,
    clear: () => {},
    getItem: () => null,
    key: () => null,
    removeItem: () => {},
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
  };
  try {
    resetPhoneTourSessionForTests();
    (globalThis as { localStorage?: Storage }).localStorage = throwingStorage;
    assert.equal(isPhoneTourActive(false), true);
    markPhoneTourDismissed();
    assert.equal(isPhoneTourActive(false), false);
    // Dibuka ulang manual masih bisa aktif.
    assert.equal(isPhoneTourActive(true), true);
  } finally {
    resetPhoneTourSessionForTests();
    (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
  }
});

test('screenActions & JuraganPhoneUI: mengunci semua klik/navigasi HP saat Panduan HP aktif', () => {
  const actionsSrc = readFileSync(resolve('src/ui/phone/screenActions.ts'), 'utf8');
  assert.ok(actionsSrc.includes("host.activeTab === 'home' && isPhoneTourActive(host.showPhoneGuide)"));
  assert.ok(actionsSrc.includes("pick('#btn-next-phone-guide')"));
  assert.ok(actionsSrc.includes("pick('#btn-prev-phone-guide')"));
  assert.ok(actionsSrc.includes("pick('#btn-dismiss-phone-guide')"));

  const uiSrc = readFileSync(resolve('src/ui/phone/JuraganPhoneUI.ts'), 'utf8');
  assert.ok(uiSrc.includes("return this.activeTab === 'home' && isPhoneTourActive(this.showPhoneGuide)"));
  // Keempat listener luar layar (#phone-nav-back, #phone-home-bar, #phone-nav-close, overlay) dijaga isTourLocked().
  const guardMatches = uiSrc.match(/if \(this\.isTourLocked\(\)\) return;/g) ?? [];
  assert.equal(guardMatches.length, 4);
  assert.ok(uiSrc.includes('if (!force && this.isTourLocked()) return;'));
  assert.ok(uiSrc.includes("classList.toggle('phone-tour-locked', this.isTourLocked())"));
});

test('style.css: kartu Panduan HP sticky di bawah, kompak di landscape pendek, & ikon terkunci', () => {
  const css = readFileSync(resolve('src/style.css'), 'utf8');
  assert.match(css, /\.phone-tour-card\s*\{[\s\S]*?position:\s*sticky;[\s\S]*?bottom:\s*6px;/);
  assert.match(css, /\.phone-home\.tour-active\s+\.phone-app-icon\s*\{[\s\S]*?pointer-events:\s*none;/);
  assert.match(css, /\.phone-home\.tour-active\s+\.phone-app-icon\.tour-spotlight\s*\{[\s\S]*?scroll-margin-bottom:/);
  assert.ok(css.includes('@media (max-height: 460px)'));
  assert.ok(css.includes('body.auto-landscape-rotated .phone-tour-card'));
  assert.ok(css.includes('.phone-device.phone-tour-locked .phone-nav-bar'));
});
