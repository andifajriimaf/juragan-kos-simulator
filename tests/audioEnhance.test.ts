import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AudioCore } from '../src/audio/core.ts';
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

test('AmbiencePlayer: sinkronkan cuaca hujan/salju/cerah & resetNodes aman tanpa error', () => {
  const core = new AudioCore();
  const amb = new AmbiencePlayer(core, () => {});
  amb.update(0.1, 9.0, 'sunny', false, false, 'tile');
  assert.equal(amb.isRaining, false);
  assert.equal(amb.isSnowing, false);

  amb.update(0.1, 14.0, 'rain', false, false, 'road');
  assert.equal(amb.isRaining, true);
  assert.equal(amb.isSnowing, false);

  amb.update(0.1, 20.0, 'snow', false, true, 'tile');
  assert.equal(amb.isRaining, false);
  assert.equal(amb.isSnowing, true);

  assert.doesNotThrow(() => amb.resetNodes());
});
