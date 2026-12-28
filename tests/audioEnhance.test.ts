import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AudioCore, sanitizeAudioSettings } from '../src/audio/core.ts';
import { AmbiencePlayer } from '../src/audio/ambience.ts';
import { SoundEffects, buildThunderProfile } from '../src/audio/effects.ts';
import { sfx } from '../src/audio/index.ts';

test('AudioCore: updateSettings, mute, effectiveAmbienceVol, & dispose berjalan aman tanpa AudioContext', () => {
  const core = new AudioCore();
  core.updateSettings({ muted: false, master: 0.8, sfx: 0.85, bgm: 0.5, ambience: 0.6 });
  assert.ok(core.effectiveAmbienceVol(0.2) > 0);
  core.updateSettings({ muted: true });
  assert.equal(core.effectiveAmbienceVol(0.2), 0);
  core.setDucking(true);
  core.setBgmWarmth(2200);
  assert.doesNotThrow(() => core.dispose());
});

test('AudioCore.noiseBurst: mengaktifkan loop buffer agar burst >2s (angin salju) tidak terpotong', () => {
  const src = readFileSync(resolve('src/audio/core.ts'), 'utf8');
  const idx = src.indexOf('noiseBurst(');
  assert.ok(idx !== -1);
  const block = src.slice(idx, idx + 1500);
  assert.ok(block.includes('src.loop = true'), 'noiseBurst wajib mengaktifkan src.loop = true');
});

test('SoundEffects & sfx facade: seluruh SFX lama & baru aman dipanggil di lingkungan headless', () => {
  const core = new AudioCore();
  const effects = new SoundEffects(core);
  assert.doesNotThrow(() => {
    effects.playClick();
    effects.playCash();
    effects.playFootstep('tile');
    effects.playFootstep('grass');
    effects.playFootstep('road');
    effects.playDoor(true);
    effects.playDoor(false);
    effects.playSweep();
    effects.playRepair();
    effects.playWhatsapp();
    effects.playCheer();
    effects.playLevelUp();
    effects.playWaterPlant();
    effects.playSplash();
    effects.playShippingBox();
    effects.playBell();
    effects.playPlace();
    effects.playWindChime(0.8);
    effects.playClockTick(0.7);
    effects.playThunder(0.4, -0.2);
  });
  // Pastikan semua method publik juga tersedia di facade sfx
  assert.equal(typeof sfx.playWaterPlant, 'function');
  assert.equal(typeof sfx.playSplash, 'function');
  assert.equal(typeof sfx.playShippingBox, 'function');
  assert.equal(typeof sfx.playLevelUp, 'function');
  assert.equal(typeof sfx.playClockTick, 'function');

  const near = buildThunderProfile(0.1, 0.3);
  const far = buildThunderProfile(0.9, -0.3);
  assert.ok(near.volume > far.volume);
  assert.ok(near.delay < far.delay);
});

test('sfx.playNotification: bunyi per tingkat notifikasi aman & tersedia di facade', () => {
  const core = new AudioCore();
  const effects = new SoundEffects(core);
  assert.doesNotThrow(() => {
    effects.playNotification('sukses');
    effects.playNotification('info');
    effects.playNotification('peringatan');
    effects.playNotification('mendesak');
    effects.playNotification('kritis');
    effects.playNotification('pencapaian');
    // Cooldown per tingkat: panggilan beruntun tidak menumpuk & tetap aman.
    effects.playNotification('sukses');
    effects.playNotification('kritis');
  });
  assert.equal(typeof sfx.playNotification, 'function');
});

test('AudioCore: guard background mencegah AudioContext hidup lagi saat tab tersembunyi', () => {
  const core = new AudioCore();
  assert.equal(typeof core.setBackgrounded, 'function');
  // Tanpa window/AudioContext (lingkungan node) keduanya harus aman dipanggil.
  assert.doesNotThrow(() => {
    core.setBackgrounded(true);
    core.resumeIfNeeded();
    core.setBackgrounded(false);
    core.resumeIfNeeded();
    core.dispose();
  });
  core.setBackgrounded(true);
  core.dispose();
  // dispose() wajib mengembalikan status background ke awal.
  assert.doesNotThrow(() => core.resumeIfNeeded());
});

test('AmbiencePlayer: sinkronkan cuaca hujan/mendung/cerah & resetNodes aman tanpa error', () => {
  const core = new AudioCore();
  const amb = new AmbiencePlayer(core, () => {});
  amb.update(0.1, 9.0, 'sunny', false, false, 'tile');
  assert.equal(amb.isRaining, false);
  assert.equal(amb.isSnowing, false);

  amb.update(0.1, 14.0, 'rain', false, false, 'road');
  assert.equal(amb.isRaining, true);
  assert.equal(amb.isSnowing, false);

  amb.update(0.1, 20.0, 'cloudy', false, true, 'tile');
  assert.equal(amb.isRaining, false);
  assert.equal(amb.isSnowing, false);

  assert.doesNotThrow(() => amb.resetNodes());
});

test('F6-03: ensure() tidak menyalakan AudioContext saat game pause', () => {
  const core = new AudioCore();
  let resumes = 0;
  core.ctx = {
    state: 'suspended',
    currentTime: 0,
    resume: () => {
      resumes += 1;
      return Promise.resolve();
    },
    close: () => Promise.resolve(),
  } as unknown as AudioContext;
  // masterGain palsu cukup truthy agar ensure() tidak membangun graph node baru.
  (core as unknown as { masterGain: unknown }).masterGain = {};
  // Di node tidak ada `window`; ensure() berhenti lebih awal bila window tidak tersedia.
  const g = globalThis as unknown as { window?: unknown };
  const hadWindow = 'window' in g;
  g.window = {};

  try {
    core.gamePaused = true;
    core.ensure();
    assert.equal(resumes, 0, 'SFX/UI saat pause tidak boleh menghidupkan AudioContext lagi');

    core.gamePaused = false;
    core.ensure();
    assert.equal(resumes, 1);

    core.setBackgrounded(true);
    core.ensure();
    assert.equal(resumes, 1, 'tab tersembunyi tetap menahan resume');
    core.setBackgrounded(false);
    core.ensure();
    assert.equal(resumes, 2);
  } finally {
    if (hadWindow) {
      (globalThis as unknown as { window: unknown }).window = g.window;
    } else {
      delete (globalThis as { window?: unknown }).window;
    }
  }

  core.dispose();
});

test('F6-04: suara kendaraan lewat channel ambience & ikut volume ambience', () => {
  const core = new AudioCore();
  core.updateSettings({ muted: false, master: 1, sfx: 1, bgm: 1, ambience: 0 });
  assert.equal(core.effectiveAmbienceVol(0.2), 0, 'volume ambience 0% membisukan suara lingkungan');
  core.updateSettings({ ambience: 0.6 });
  assert.ok(core.effectiveAmbienceVol(0.2) > 0);

  const buses: (string | undefined)[] = [];
  core.tone = (_freq, _duration, _type, _volume, _delay, _slideTo, _isBgm, _filterHz, bus) => {
    buses.push(bus);
  };
  core.noiseBurst = (_duration, _volume, _filterType, _freq, _q, _delay, _isBgm, bus) => {
    buses.push(bus);
  };
  core.ctx = {
    state: 'running',
    currentTime: 0,
    close: () => Promise.resolve(),
  } as unknown as AudioContext;

  const carAmb = new AmbiencePlayer(core, () => {});
  carAmb.updateTraffic(1.5, true, { kind: 'car', proximity: 1 });
  assert.ok(buses.length >= 3);
  assert.ok(buses.every((b) => b === 'ambience'), 'suara mobil lewat channel ambience');

  buses.length = 0;
  const motorAmb = new AmbiencePlayer(core, () => {});
  motorAmb.updateTraffic(1.5, true, { kind: 'motor', proximity: 1 });
  assert.equal(buses.length, 2);
  assert.ok(buses.every((b) => b === 'ambience'), 'suara motor lewat channel ambience');

  core.ctx = null;
  core.dispose();
});

test('F6-05: preferensi audio dari localStorage divalidasi, data rusak tidak menghasilkan NaN', () => {
  const broken = sanitizeAudioSettings({
    muted: 'ya',
    master: 'rusak',
    sfx: -2,
    bgm: 3,
    ambience: Number.NaN,
  });
  assert.equal(broken.muted, false);
  assert.equal(broken.master, 0.8);
  assert.equal(broken.sfx, 0);
  assert.equal(broken.bgm, 1);
  assert.equal(broken.ambience, 0.45);
  for (const v of [broken.master, broken.sfx, broken.bgm, broken.ambience]) {
    assert.ok(typeof v === 'number' && Number.isFinite(v));
  }

  const parsed = sanitizeAudioSettings(
    JSON.parse('{"muted":false,"master":null,"sfx":"0.5","bgm":0.2,"ambience":0.4}')
  );
  assert.equal(parsed.master, 0.8);
  assert.equal(parsed.sfx, 0.85);
  assert.equal(parsed.bgm, 0.2);
  assert.equal(parsed.ambience, 0.4);

  assert.deepEqual(sanitizeAudioSettings(null), {
    muted: false,
    master: 0.8,
    sfx: 0.85,
    bgm: 0.45,
    ambience: 0.45,
  });

  const core = new AudioCore();
  core.updateSettings({ master: Number.NaN, ambience: 'x' as unknown as number });
  assert.ok(Number.isFinite(core.settings.master));
  assert.ok(Number.isFinite(core.settings.sfx));
  assert.ok(Number.isFinite(core.effectiveAmbienceVol(0.2)));
  core.dispose();

  const coreSrc = readFileSync(resolve('src/audio/core.ts'), 'utf8');
  assert.ok(coreSrc.includes('sanitizeAudioSettings(JSON.parse(raw), this.settings)'));
});
