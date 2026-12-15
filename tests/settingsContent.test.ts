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

test('audio tab renders volume percentages and mute state', () => {
  const html = renderSettingsModalHtml(input());
  assert.match(html, /Volume Utama \(Master\)<\/span>\s*<span id="lbl-vol-master">80%/);
  assert.match(html, /id="lbl-vol-sfx">50%/);
  assert.match(html, /id="lbl-vol-bgm">25%/);
  assert.match(html, /Suara: NYALA/);
  assert.match(renderSettingsModalHtml(input({ audio: { ...input().audio, muted: true } })), /Suara: MATI/);
});

test('kos name is escaped before it reaches the input value', () => {
  const html = renderSettingsModalHtml(input({ activeTab: 'kos', kosName: `Kos "Mawar" <script>` }));
  assert.match(html, /value="Kos &quot;Mawar&quot; &lt;script&gt;"/);
  assert.doesNotMatch(html, /<script>/);
});

test('camera, graphics and dev-only weather/season labels follow their state', () => {
  const prod = renderSettingsModalHtml(input({ activeTab: 'kos', showDevWeatherControls: false }));
  assert.match(prod, /Kamera: Diorama Isometrik/);
  assert.match(prod, /Grafis: Standar/);
  assert.doesNotMatch(prod, /btn-toggle-weather/);
  assert.doesNotMatch(prod, /btn-toggle-season/);

  const devSunny = renderSettingsModalHtml(input({ activeTab: 'kos', showDevWeatherControls: true, day: 1 }));
  assert.match(devSunny, /Cuaca: Cerah/);
  assert.match(devSunny, /Musim: 🌸 Semi/);

  const close = renderSettingsModalHtml(
    input({ activeTab: 'kos', showDevWeatherControls: true, cameraMode: 'third-person', graphicsLite: true, weather: 'rain', day: 25 })
  );
  assert.match(close, /Kamera: Third-Person Dekat/);
  assert.match(close, /Grafis: Ringan/);
  assert.match(close, /Hujan Deras/);
  assert.match(close, /Musim: 🍂 Gugur/);

  const win = renderSettingsModalHtml(input({ activeTab: 'kos', showDevWeatherControls: true, weather: 'snow', day: 32 }));
  assert.match(win, /Cuaca: Salju/);
  assert.match(win, /Musim: ❄️ Salju/);
});

test('new branch button only unlocks with the land upgrade and 4.8 rating', () => {
  const locked = renderSettingsModalHtml(input({ activeTab: 'save', hasLandUpgrade: true, rating: 4.7 }));
  assert.match(locked, /id="btn-prestige-branch" class="btn-secondary"/);

  const unlocked = renderSettingsModalHtml(input({ activeTab: 'save', hasLandUpgrade: true, rating: 4.8, branchCount: 2 }));
  assert.match(unlocked, /id="btn-prestige-branch" class="btn-success"/);
  assert.match(unlocked, /Buka Cabang #3/);
});

test('text speed chips mark the active preset', () => {
  const html = renderSettingsModalHtml(input({ activeTab: 'kos' }));
  // Default ke Cepat saat input tidak diisi
  assert.match(html, /id="btn-text-speed-cepat" class="btn-primary"/);
  assert.match(html, /id="btn-text-speed-instan" class="btn-secondary"/);

  const slow = renderSettingsModalHtml(input({ activeTab: 'kos', textSpeed: 'lambat' }));
  assert.match(slow, /id="btn-text-speed-lambat" class="btn-primary"/);
});

test('difficulty chips mark the active preset and stay locked mid-game', () => {
  const normal = renderSettingsModalHtml(input({ activeTab: 'kos' }));
  assert.match(normal, /id="btn-difficulty-normal" class="btn-primary" disabled/);
  assert.match(normal, /Keseimbangan standar game/);

  const ketat = renderSettingsModalHtml(input({ activeTab: 'kos', difficulty: 'ketat' }));
  assert.match(ketat, /id="btn-difficulty-ketat" class="btn-primary" disabled/);
  assert.match(ketat, /Modal tipis, tagihan lebih besar/);
});

test('motion row defaults to following the phone and can be reduced', () => {
  const auto = renderSettingsModalHtml(input({ activeTab: 'kos' }));
  assert.match(auto, /id="btn-motion-auto" class="btn-primary"/);
  assert.match(auto, /id="btn-motion-reduce" class="btn-secondary"/);

  const reduced = renderSettingsModalHtml(input({ activeTab: 'kos', motion: 'reduce' }));
  assert.match(reduced, /id="btn-motion-reduce" class="btn-primary"/);
  assert.match(reduced, /id="btn-motion-auto" class="btn-secondary"/);
});
