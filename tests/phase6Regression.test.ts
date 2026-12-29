import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultGraphicsPresetForDevice,
  GRAPHICS_PRESETS,
  GRAPHICS_PRESET_ORDER,
  nextGraphicsPreset,
  parseGraphicsPreset,
  resolvePixelRatioCap,
  resolvePostProcessEnabled,
  resolveKosRenderMode,
  resolveTextureBudget,
} from '../src/game/core/graphicsPreset.ts';
import { AmbiencePlayer } from '../src/audio/ambience.ts';
import { AudioCore } from '../src/audio/core.ts';

test('Phase 6 graphics preset contract: urutan, migrasi, default device, dan nilai preset stabil', () => {
  assert.deepEqual(GRAPHICS_PRESET_ORDER, ['hemat', 'standar', 'tinggi']);
  assert.equal(parseGraphicsPreset('lite', 'standar'), 'hemat');
  assert.equal(parseGraphicsPreset('standard', 'hemat'), 'standar');
  assert.equal(parseGraphicsPreset('tinggi', 'hemat'), 'tinggi');
  assert.equal(parseGraphicsPreset('aneh', 'standar'), 'standar');
  assert.equal(nextGraphicsPreset('hemat'), 'standar');
  assert.equal(nextGraphicsPreset('standar'), 'tinggi');
  assert.equal(nextGraphicsPreset('tinggi'), 'hemat');

  assert.equal(defaultGraphicsPresetForDevice(true, true), 'hemat');
  assert.equal(defaultGraphicsPresetForDevice(false, true), 'standar');
  assert.equal(defaultGraphicsPresetForDevice(false, false), 'tinggi');

  const h = GRAPHICS_PRESETS.hemat;
  const s = GRAPHICS_PRESETS.standar;
  const t = GRAPHICS_PRESETS.tinggi;
  assert.equal(h.postProcessDesktop, false);
  assert.equal(s.postProcessDesktop, false);
  assert.equal(t.postProcessDesktop, true);
  assert.equal(h.envRefreshEnabled, false);
  assert.equal(s.envRefreshEnabled, true);
  assert.equal(t.envRefreshEnabled, true);
  assert.deepEqual([h.targetFps, s.targetFps, t.targetFps], [30, 45, 60]);
  assert.ok(h.weatherParticleScale < s.weatherParticleScale && s.weatherParticleScale < t.weatherParticleScale);
  assert.ok(h.cameraFar < s.cameraFar && s.cameraFar < t.cameraFar);
});

test('kualitas grafis HP: iOS/iPadOS tidak diperlakukan seperti Android low-end', () => {
  // Pixel ratio statis per preset & kelas perangkat (iOS tajam, Android low-end lebih hemat, desktop 1,5).
  assert.equal(resolvePixelRatioCap('tinggi', false, false), 1.5);
  assert.equal(resolvePixelRatioCap('hemat', true, false), 1.0);
  assert.equal(resolvePixelRatioCap('standar', true, false), 1.5);
  assert.equal(resolvePixelRatioCap('tinggi', true, false), 2.0);
  assert.equal(resolvePixelRatioCap('standar', true, true), 1.25);
  assert.ok(resolvePixelRatioCap('tinggi', true, false) > resolvePixelRatioCap('tinggi', true, true));

  // Post-processing: aktif di iOS preset Standar/Tinggi & desktop Tinggi; Android low-end tanpa post-process.
  assert.equal(resolvePostProcessEnabled('standar', true, false), true);
  assert.equal(resolvePostProcessEnabled('tinggi', true, false), true);
  assert.equal(resolvePostProcessEnabled('hemat', true, false), false);
  assert.equal(resolvePostProcessEnabled('standar', true, true), false);
  assert.equal(resolvePostProcessEnabled('standar', false, false), false);
  assert.equal(resolvePostProcessEnabled('tinggi', false, false), true);

  // Budget tekstur prosedural: desktop > iOS/iPad > Android low-end.
  assert.equal(resolveTextureBudget(false, false).maxSize, 768);
  assert.equal(resolveTextureBudget(true, false).maxSize, 512);
  assert.equal(resolveTextureBudget(true, true).maxSize, 256);
  assert.ok(resolveTextureBudget(true, false).anisotropyCap > resolveTextureBudget(true, true).anisotropyCap);
});

test('Phase 6 audio traffic: updateTraffic hormati cooldown, nearRoad, dan jenis kendaraan', () => {
  const calls: { kind: string; args: unknown[] }[] = [];
  const fakeCore = {
    ctx: { state: 'running' },
    settings: { muted: false },
    effectiveAmbienceVol: (v: number) => v,
    tone: (...args: unknown[]) => calls.push({ kind: 'tone', args }),
    noiseBurst: (...args: unknown[]) => calls.push({ kind: 'noise', args }),
  };

  const ambience = new AmbiencePlayer(fakeCore as unknown as AudioCore, () => {});

  // jauh dari jalan / tanpa kendaraan => no-op
  ambience.updateTraffic(5, false, { kind: 'motor', proximity: 1 });
  ambience.updateTraffic(5, true, null);
  assert.equal(calls.length, 0);

  // kendaraan motor memicu bunyi lalu cooldown aktif
  ambience.updateTraffic(2, true, { kind: 'motor', proximity: 1 });
  const afterMotor = calls.length;
  assert.ok(afterMotor > 0);
  ambience.updateTraffic(0.1, true, { kind: 'motor', proximity: 1 });
  assert.equal(calls.length, afterMotor);

  // setelah cooldown habis, mobil juga memicu bunyi
  ambience.updateTraffic(10, true, { kind: 'car', proximity: 0.8 });
  assert.ok(calls.length > afterMotor);
});

test('Phase 6 ambience default lebih pelan (tidak menutup BGM/SFX)', () => {
  const core = new AudioCore();
  assert.equal(core.settings.ambience, 0.45);
  assert.equal(core.settings.master, 0.8);
  assert.equal(core.settings.sfx, 0.85);
  assert.equal(core.settings.bgm, 0.45);
});

test('Kos Android hanya menambah FXAA di Standar dan Tinggi tanpa mengaktifkan composer', () => {
  for (const preset of GRAPHICS_PRESET_ORDER) {
    assert.equal(resolvePostProcessEnabled(preset, true, true), false);
    assert.equal(resolveKosRenderMode(preset, true, true), preset === 'hemat' ? 'direct' : 'fxaa');
    assert.equal(resolveKosRenderMode(preset, true, false), preset === 'hemat' ? 'direct' : 'composer');
    assert.equal(resolveKosRenderMode(preset, false, false), preset === 'tinggi' ? 'composer' : 'direct');
  }
  assert.equal(resolvePixelRatioCap('standar', true, true), 1.25);
  assert.equal(resolvePixelRatioCap('tinggi', true, true), 1.5);
});
