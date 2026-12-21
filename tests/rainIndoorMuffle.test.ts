import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AudioCore } from '../src/audio/core.ts';
import { AmbiencePlayer } from '../src/audio/ambience.ts';
import {
  getRainAmbienceMix,
  getRainOneShotMix,
  RAIN_AMBIENCE_INDOOR,
  RAIN_AMBIENCE_OUTDOOR,
  RAIN_ONESHOT_INDOOR,
  RAIN_ONESHOT_OUTDOOR,
} from '../src/audio/rainMuffle.ts';

class FakeAudioParam {
  public value: number;
  public readonly targets: { value: number; time: number; tc: number }[] = [];

  constructor(initial: number) {
    this.value = initial;
  }

  public setTargetAtTime(value: number, time: number, tc: number): void {
    this.targets.push({ value, time, tc });
    this.value = value;
  }
}

class FakeGainNode {
  public readonly gain = new FakeAudioParam(1);
  public connect(_dest: unknown): void {}
  public disconnect(): void {}
}

class FakeFilterNode {
  public type = '';
  public readonly frequency = new FakeAudioParam(350);
  public readonly Q = new FakeAudioParam(1);
  public connect(_dest: unknown): void {}
  public disconnect(): void {}
}

class FakeSourceNode {
  public buffer: unknown = null;
  public loop = false;
  public started = false;
  public connect(_dest: unknown): void {}
  public disconnect(): void {}
  public start(): void {
    this.started = true;
  }
  public stop(): void {}
}

function makeFakeContext() {
  const created = { sources: 0, filters: 0, gains: 0 };
  const ctx = {
    currentTime: 2,
    state: 'running',
    sampleRate: 100,
    destination: {},
    createBuffer(channels: number, length: number, sampleRate: number) {
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData: () => new Float32Array(length),
      };
    },
    createBufferSource() {
      created.sources += 1;
      return new FakeSourceNode();
    },
    createBiquadFilter() {
      created.filters += 1;
      return new FakeFilterNode();
    },
    createGain() {
      created.gains += 1;
      return new FakeGainNode();
    },
  };
  return { ctx, created };
}

interface AmbienceInternals {
  rainGain: FakeGainNode | null;
  rainFilter: FakeFilterNode | null;
  drizzleGain: FakeGainNode | null;
  drizzleFilter: FakeFilterNode | null;
}

test('mix ambience hujan di dalam kamar lebih lirih & lebih teredam daripada di halaman', () => {
  const out = getRainAmbienceMix(false);
  const inn = getRainAmbienceMix(true);
  assert.equal(out, RAIN_AMBIENCE_OUTDOOR);
  assert.equal(inn, RAIN_AMBIENCE_INDOOR);
  // Nilai luar dipertahankan seperti semula.
  assert.equal(out.rainGain, 0.165);
  assert.equal(out.rainFilterHz, 840);
  assert.equal(out.drizzleGain, 0.062);
  assert.equal(out.drizzleFilterHz, 2350);
  assert.equal(out.snowGain, 0.075);
  assert.equal(out.snowFilterHz, 380);
  // Di dalam kamar: volume lebih kecil & filter lebih rendah (teredam dari balik atap).
  assert.ok(inn.rainGain < out.rainGain);
  assert.ok(inn.rainFilterHz < out.rainFilterHz);
  assert.ok(inn.drizzleGain < out.drizzleGain);
  assert.ok(inn.drizzleFilterHz < out.drizzleFilterHz);
  assert.ok(inn.snowGain < out.snowGain);
  assert.ok(inn.snowFilterHz < out.snowFilterHz);
  // Objek mix dibagikan (tanpa alokasi baru tiap frame).
  assert.equal(getRainAmbienceMix(false), getRainAmbienceMix(false));
  assert.equal(getRainAmbienceMix(true), getRainAmbienceMix(true));
});

test('bunyi tetes/gemericik air hujan lebih lirih, rendah, & teredam di dalam kamar', () => {
  const out = getRainOneShotMix(false);
  const inn = getRainOneShotMix(true);
  assert.equal(out, RAIN_ONESHOT_OUTDOOR);
  assert.equal(inn, RAIN_ONESHOT_INDOOR);
  assert.equal(out.volumeMul, 1);
  assert.equal(out.toneMul, 1);
  assert.equal(out.filterHz, 2400);
  assert.equal(out.decaySec, 0.055);
  assert.ok(inn.volumeMul < out.volumeMul);
  assert.ok(inn.toneMul < out.toneMul);
  assert.ok(inn.filterHz < out.filterHz);
  assert.ok(inn.decaySec > out.decaySec);
  assert.equal(getRainOneShotMix(true), getRainOneShotMix(true));
});

test('masuk kamar saat hujan mengubah volume & nada hujan tanpa membuat node audio baru', () => {
  const core = new AudioCore();
  core.settings = { muted: false, master: 1, sfx: 1, bgm: 1, ambience: 1 };
  const { ctx, created } = makeFakeContext();
  core.ctx = ctx as unknown as AudioContext;

  const amb = new AmbiencePlayer(core, () => {});
  const inner = amb as unknown as AmbienceInternals;

  // Hujan di halaman: lapisan hujan & drizzle jelas (mix outdoor).
  amb.update(0.1, 12, 'rain', false, false, 'grass');
  const rainGain = inner.rainGain;
  const rainFilter = inner.rainFilter;
  const drizzleGain = inner.drizzleGain;
  const drizzleFilter = inner.drizzleFilter;
  assert.ok(rainGain);
  assert.ok(rainFilter);
  assert.ok(drizzleGain);
  assert.ok(drizzleFilter);
  assert.ok(Math.abs(rainGain.gain.value - RAIN_AMBIENCE_OUTDOOR.rainGain) < 1e-9);
  assert.ok(Math.abs(rainFilter.frequency.value - RAIN_AMBIENCE_OUTDOOR.rainFilterHz) < 1e-9);
  assert.ok(Math.abs(drizzleGain.gain.value - RAIN_AMBIENCE_OUTDOOR.drizzleGain) < 1e-9);
  assert.ok(Math.abs(drizzleFilter.frequency.value - RAIN_AMBIENCE_OUTDOOR.drizzleFilterHz) < 1e-9);
  const nodesAfterRain = { ...created };

  // Masuk kamar: volume turun & filter bergeser rendah tanpa membuat node baru.
  amb.update(0.1, 12, 'rain', false, true, 'tile');
  assert.ok(Math.abs(rainGain.gain.value - RAIN_AMBIENCE_INDOOR.rainGain) < 1e-9);
  assert.ok(Math.abs(rainFilter.frequency.value - RAIN_AMBIENCE_INDOOR.rainFilterHz) < 1e-9);
  assert.ok(Math.abs(drizzleGain.gain.value - RAIN_AMBIENCE_INDOOR.drizzleGain) < 1e-9);
  assert.ok(Math.abs(drizzleFilter.frequency.value - RAIN_AMBIENCE_INDOOR.drizzleFilterHz) < 1e-9);
  assert.ok(rainGain.gain.value < RAIN_AMBIENCE_OUTDOOR.rainGain, 'volume hujan turun di dalam kamar');
  assert.ok(rainFilter.frequency.value < RAIN_AMBIENCE_OUTDOOR.rainFilterHz, 'nada hujan lebih teredam');
  assert.deepEqual(created, nodesAfterRain, 'masuk kamar tidak membuat node audio baru');

  // Tetap di dalam kamar: tidak menulis ulang target tiap frame.
  const rainTargets = rainGain.gain.targets.length;
  const filterTargets = rainFilter.frequency.targets.length;
  amb.update(0.1, 12, 'rain', false, true, 'tile');
  amb.update(0.1, 12, 'rain', false, true, 'tile');
  assert.equal(rainGain.gain.targets.length, rainTargets);
  assert.equal(rainFilter.frequency.targets.length, filterTargets);
  assert.deepEqual(created, nodesAfterRain);

  // Keluar kamar: suara hujan kembali jernih (mix outdoor).
  amb.update(0.1, 12, 'rain', false, false, 'grass');
  assert.ok(Math.abs(rainGain.gain.value - RAIN_AMBIENCE_OUTDOOR.rainGain) < 1e-9);
  assert.ok(Math.abs(rainFilter.frequency.value - RAIN_AMBIENCE_OUTDOOR.rainFilterHz) < 1e-9);
  assert.ok(Math.abs(drizzleGain.gain.value - RAIN_AMBIENCE_OUTDOOR.drizzleGain) < 1e-9);
  assert.deepEqual(created, nodesAfterRain, 'keluar kamar tidak membuat node audio baru');

  // Salju di dalam kamar memakai mix salju indoor.
  amb.update(0.1, 12, 'snow', false, true, 'tile');
  assert.ok(Math.abs(rainGain.gain.value - RAIN_AMBIENCE_INDOOR.snowGain) < 1e-9);
  assert.ok(Math.abs(rainFilter.frequency.value - RAIN_AMBIENCE_INDOOR.snowFilterHz) < 1e-9);

  amb.resetNodes();
  core.ctx = null;
});

test('AmbiencePlayer memakai modul redaman hujan untuk loop & bunyi tetes air', () => {
  const src = readFileSync(resolve('src/audio/ambience.ts'), 'utf8');
  assert.ok(src.includes("from './rainMuffle.ts'"));
  assert.ok(src.includes('const mix = getRainAmbienceMix(this.isIndoors)'));
  assert.ok(src.includes('const mix = getRainOneShotMix(indoors)'));
  assert.ok(src.includes('this.playRainDrop(isIndoors)'));
  assert.ok(
    src.includes('rainingNow !== this.isRaining || snowingNow !== this.isSnowing || isIndoors !== this.isIndoors'),
    'perubahan status indoor memicu penyetelan volume/nada hujan'
  );
  const syncStart = src.indexOf('syncRainGain()');
  const syncEnd = src.indexOf('private ensureRainLoop()');
  assert.ok(syncStart > 0 && syncEnd > syncStart);
  const syncBody = src.slice(syncStart, syncEnd);
  assert.ok(syncBody.includes('setTargetAtTime'), 'volume/nada diatur halus pada node yang sudah ada');
  assert.ok(!syncBody.includes('createGain'));
  assert.ok(!syncBody.includes('createBiquadFilter'));
  assert.ok(!syncBody.includes('createBufferSource'));
});
