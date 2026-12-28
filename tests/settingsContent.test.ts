import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderSettingsModalHtml, type SettingsContentInput } from '../src/ui/settings/settingsContent.ts';

function input(overrides: Partial<SettingsContentInput> = {}): SettingsContentInput {
  return {
    activeTab: 'audio',
    audio: { master: 0.8, sfx: 0.5, bgm: 0.25, muted: false },
    kosName: 'Kos Berkah',
    cameraMode: 'isometric',
    graphicsLite: false,
    weather: 'clear',
    branchCount: 1,
    rating: 3.2,
    hasLandUpgrade: false,
    ...overrides,
  };
}

test('all three tabs are always present and only the active one is highlighted', () => {
  for (const tab of ['audio', 'kos', 'save'] as const) {
    const html = renderSettingsModalHtml(input({ activeTab: tab }));
    assert.match(html, new RegExp(`class="settings-tab active" data-set-tab="${tab}"`));
    assert.doesNotMatch(html, /data-set-tab="tes"/);
    for (const other of ['audio', 'kos', 'save'] as const) {
      if (other !== tab) assert.doesNotMatch(html, new RegExp(`class="settings-tab active" data-set-tab="${other}"`));
    }
  }
});

test('Mode Tes tab hanya tampil di build dev (showTestMode)', () => {
  const prod = renderSettingsModalHtml(input({ activeTab: 'save' }));
  assert.doesNotMatch(prod, /data-set-tab="tes"/);
  assert.doesNotMatch(prod, /btn-test-/);

  const dev = renderSettingsModalHtml(input({ activeTab: 'tes', showTestMode: true }));
  assert.match(dev, /class="settings-tab active" data-set-tab="tes"/);
  assert.match(dev, /id="btn-test-unlock-all"/);
  assert.match(dev, /id="btn-test-custom-start"/);
  // Tab tes di build non-dev jatuh ke tab Save, tidak membocorkan panel Mode Tes.
  const fallback = renderSettingsModalHtml(input({ activeTab: 'tes', showTestMode: false }));
  assert.doesNotMatch(fallback, /btn-test-/);
});

test('audio tab renders volume percentages and mute state', () => {
  const html = renderSettingsModalHtml(input());
  assert.match(html, /Volume Utama \(Master\)<\/span>\s*<span id="lbl-vol-master">80%/);
  assert.match(html, /id="lbl-vol-sfx">50%/);
  assert.match(html, /id="lbl-vol-bgm">25%/);
  assert.match(html, /id="rng-ambience"/);
  assert.match(html, /Suara: NYALA/);
  assert.match(renderSettingsModalHtml(input({ audio: { ...input().audio, muted: true } })), /Suara: MATI/);

  const withAmb = renderSettingsModalHtml(
    input({ audio: { ...input().audio, ambience: 0.4 } })
  );
  assert.match(withAmb, /id="lbl-vol-ambience">40%/);
  assert.match(withAmb, /id="rng-ambience"[^>]*value="40"/);
});

test('kos name is escaped before it reaches the input value', () => {
  const html = renderSettingsModalHtml(input({ activeTab: 'kos', kosName: `Kos "Mawar" <script>` }));
  assert.match(html, /value="Kos &quot;Mawar&quot; &lt;script&gt;"/);
  assert.doesNotMatch(html, /<script>/);
});

test('camera, graphics and dev-only weather/season labels follow their state', () => {
  const prod = renderSettingsModalHtml(input({ activeTab: 'kos', showDevWeatherControls: false }));
  assert.match(prod, /Kamera: Isometrik/);
  assert.match(prod, /Grafis: Standar/);
  assert.doesNotMatch(prod, /btn-toggle-weather/);
  assert.doesNotMatch(prod, /btn-toggle-season/);
  assert.doesNotMatch(prod, /btn-edit-char/);

  const devSunny = renderSettingsModalHtml(input({ activeTab: 'kos', showDevWeatherControls: true, day: 1 }));
  assert.match(devSunny, /Cuaca: Cerah/);
  assert.match(devSunny, /Musim: 🌱 Pancaroba Kering/);

  const close = renderSettingsModalHtml(
    input({ activeTab: 'kos', showDevWeatherControls: true, cameraMode: 'third-person', graphicsLite: true, weather: 'rain', day: 25 })
  );
  assert.match(close, /Kamera: Dekat \(3rd Person\)/);
  assert.match(close, /Grafis: Ringan/);
  assert.match(close, /Cuaca: Hujan/);
  assert.match(close, /Musim: 🍃 Pancaroba Basah/);

  const win = renderSettingsModalHtml(input({ activeTab: 'kos', showDevWeatherControls: true, weather: 'cloudy', day: 32 }));
  assert.match(win, /Cuaca: Mendung/);
  assert.match(win, /Musim: 🌧️ Hujan/);
});

test('new branch button only unlocks with the land upgrade and 4.8 rating', () => {
  const locked = renderSettingsModalHtml(input({ activeTab: 'save', hasLandUpgrade: true, rating: 4.7 }));
  assert.match(locked, /id="btn-prestige-branch" class="btn-secondary"/);

  const unlocked = renderSettingsModalHtml(input({ activeTab: 'save', hasLandUpgrade: true, rating: 4.8, branchCount: 2 }));
  assert.match(unlocked, /id="btn-prestige-branch" class="btn-success"/);
  assert.match(unlocked, /Buka Cabang #3/);
});

test('text speed setting is back in settings (Cepat default)', () => {
  const html = renderSettingsModalHtml(input({ activeTab: 'kos' }));
  assert.match(html, /btn-text-speed-cepat/);
  assert.match(html, /Kecepatan Teks Dialog/);
});

test('difficulty badge reflects active preset and character cannot be edited mid-game', () => {
  const normal = renderSettingsModalHtml(input({ activeTab: 'kos' }));
  assert.match(normal, /<span class="setting-lock-tag" title="Tingkat kesulitan">Normal<\/span>/);
  assert.doesNotMatch(normal, /btn-edit-char/);

  const ketat = renderSettingsModalHtml(input({ activeTab: 'kos', difficulty: 'ketat' }));
  assert.match(ketat, /<span class="setting-lock-tag" title="Tingkat kesulitan">Ketat<\/span>/);
});

test('motion row defaults to following the phone and can be reduced', () => {
  const auto = renderSettingsModalHtml(input({ activeTab: 'kos' }));
  assert.match(auto, /id="btn-motion-auto" class="btn-primary"/);
  assert.match(auto, /id="btn-motion-reduce" class="btn-secondary"/);

  const reduced = renderSettingsModalHtml(input({ activeTab: 'kos', motion: 'reduce' }));
  assert.match(reduced, /id="btn-motion-reduce" class="btn-primary"/);
  assert.match(reduced, /id="btn-motion-auto" class="btn-secondary"/);
});

test('tab Kos & Kamera diringkas dengan grup lipat dan mempertahankan state buka', () => {
  const html = renderSettingsModalHtml(input({ activeTab: 'kos' }));
  assert.match(html, /<details class="setting-group" data-set-group="tampilan" open>/);
  assert.match(html, /<details class="setting-group" data-set-group="kontrol">/);
  assert.match(html, /<details class="setting-group" data-set-group="aksesibilitas">/);
  assert.match(html, /<details class="setting-group" data-set-group="notifikasi">/);

  const reopened = renderSettingsModalHtml(
    input({ activeTab: 'kos', openGroups: { tampilan: false, kontrol: true } })
  );
  assert.match(reopened, /<details class="setting-group" data-set-group="kontrol" open>/);
  assert.match(reopened, /<details class="setting-group" data-set-group="tampilan">/);
});
