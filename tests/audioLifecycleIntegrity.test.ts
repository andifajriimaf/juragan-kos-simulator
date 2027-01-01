import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { AudioCore } from '../src/audio/core.ts';
import { BgmPlayer, getBgmPhaseConfig, type BgmMood } from '../src/audio/bgm.ts';
import { AmbiencePlayer } from '../src/audio/ambience.ts';

class ContextStub {
  state: AudioContextState = 'running';
  currentTime = 0;
  resumes = 0;
  suspends = 0;
  resume() {
    this.resumes++;
    this.state = 'running';
    return Promise.resolve();
  }
  suspend() {
    this.suspends++;
    this.state = 'suspended';
    return Promise.resolve();
  }
  close() {
    this.state = 'closed';
    return Promise.resolve();
  }
}

function replaceGlobal(name: string, value: unknown): () => void {
  const old = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, value });
  return () => {
    if (old) Object.defineProperty(globalThis, name, old);
    else Reflect.deleteProperty(globalThis, name);
  };
}

function fixture(t: TestContext, mood: BgmMood = { timeOfDay: 8, isRaining: false }) {
  let next = 0;
  const timers = new Map<number, () => void>();
  const win = Object.assign(new EventTarget(), {
    setInterval: (fn: () => void) => { timers.set(++next, fn); return next; },
    clearInterval: (id: number) => timers.delete(id),
  });
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible', hidden: false });
  const restoreWindow = replaceGlobal('window', win);
  const restoreDocument = replaceGlobal('document', doc);
  const core = new AudioCore();
  const ctx = new ContextStub();
  core.ctx = ctx as unknown as AudioContext;
  // Existing graph stub: ensure() can test lifecycle without creating audio nodes.
  (core as unknown as { masterGain: unknown }).masterGain = {};
  const bgm = new BgmPlayer(core, mood);
  t.after(() => {
    try { bgm.dispose(); core.dispose(); }
    finally { restoreWindow(); restoreDocument(); }
  });
  const hide = () => {
    doc.hidden = true;
    doc.visibilityState = 'hidden';
    doc.dispatchEvent(new Event('visibilitychange'));
  };
  const show = () => {
    doc.hidden = false;
    doc.visibilityState = 'visible';
    doc.dispatchEvent(new Event('visibilitychange'));
  };
  return { core, ctx, bgm, win, doc, timers, hide, show };
}

test('audio: background → menu pause → foreground → unpause restores exactly one scheduler', async (t) => {
  const { core, bgm, ctx, timers } = fixture(t);
  bgm.start();
  core.setBackgrounded(true);
  bgm.pauseForBackground();
  bgm.setGamePaused(true);
  core.setBackgrounded(false);
  bgm.resumeFromBackground();
  assert.equal(timers.size, 0);
  assert.equal(ctx.state, 'suspended');
  bgm.setGamePaused(false);
  assert.equal(timers.size, 1);
  await Promise.resolve();
  assert.equal(ctx.state, 'running');
  bgm.resumeFromBackground();
  bgm.start();
  assert.equal(timers.size, 1);
});

test('audio: menu pause → background → unpause must stay suspended until foreground', async (t) => {
  const { core, bgm, ctx, timers } = fixture(t);
  bgm.start();
  bgm.setGamePaused(true);
  core.setBackgrounded(true);
  bgm.pauseForBackground();
  bgm.setGamePaused(false);
  assert.equal(timers.size, 0);
  assert.equal(ctx.state, 'suspended');
  core.setBackgrounded(false);
  bgm.resumeFromBackground();
  assert.equal(timers.size, 1);
  await Promise.resolve();
  assert.equal(ctx.state, 'running');
});

test('audio: start requested while paused does not create scheduler until unpause', (t) => {
  const { bgm, timers } = fixture(t);
  bgm.setGamePaused(true);
  bgm.start();
  assert.equal(timers.size, 0);
  bgm.setGamePaused(false);
  assert.equal(timers.size, 1);
});

test('audio: start requested while backgrounded does not create scheduler', (t) => {
  const { core, bgm, timers } = fixture(t);
  core.setBackgrounded(true);
  bgm.pauseForBackground();
  bgm.start();
  assert.equal(timers.size, 0);
  core.setBackgrounded(false);
  bgm.resumeFromBackground();
  assert.equal(timers.size, 1);
});

test('audio: focus/pageshow/pointerdown do not bypass explicit native background', (t) => {
  const { core, ctx, win, hide, show } = fixture(t);
  core.ensure();
  core.setBackgrounded(true);
  ctx.state = 'suspended';
  hide();
  show();
  win.dispatchEvent(new Event('focus'));
  win.dispatchEvent(new Event('pageshow'));
  win.dispatchEvent(new Event('pointerdown'));
  assert.equal(ctx.resumes, 0);
  core.setBackgrounded(false);
  core.resumeIfNeeded();
  assert.equal(ctx.resumes, 1);
});

test('audio: pageshow/focus cannot resume a document still hidden', (t) => {
  const { core, ctx, win, hide } = fixture(t);
  core.ensure();
  hide();
  ctx.state = 'suspended';
  win.dispatchEvent(new Event('pageshow'));
  win.dispatchEvent(new Event('focus'));
  win.dispatchEvent(new Event('touchstart'));
  assert.equal(ctx.resumes, 0);
});

test('audio: blocked SFX do not allocate or queue stale audio nodes', (t) => {
  const { core, ctx } = fixture(t);
  core.setBackgrounded(true);
  ctx.state = 'suspended';
  assert.equal(core.ensure(), null);
  // Stub has no audio graph constructors; either primitive allocating a node would throw.
  assert.doesNotThrow(() => core.tone(440, 0.05));
  assert.doesNotThrow(() => core.noiseBurst(0.05, 0.1, 'lowpass', 900));
  core.setBackgrounded(false);
  core.gamePaused = true;
  assert.equal(core.ensure(), null);
  assert.doesNotThrow(() => core.tone(440, 0.05));
  assert.equal(ctx.resumes, 0);
});

test('audio: footsteps and ambience cannot run during lifecycle suspension', (t) => {
  const { core } = fixture(t);
  let steps = 0;
  const amb = new AmbiencePlayer(core, () => { steps++; });
  core.setBackgrounded(true);
  // AudioContext may report running briefly while the OS/suspend promise is pending.
  amb.update(0.1, 9, 'sunny', true, false, 'tile');
  assert.equal(steps, 0);
  core.setBackgrounded(false);
  core.gamePaused = true;
  amb.update(0.1, 9, 'sunny', true, false, 'tile');
  assert.equal(steps, 0);
  core.gamePaused = false;
  amb.update(0.1, 9, 'sunny', true, false, 'tile');
  assert.equal(steps, 1);
});

test('audio: dispose while paused forgets prior scheduler request', (t) => {
  const { core, bgm, timers } = fixture(t);
  bgm.start();
  bgm.setGamePaused(true);
  bgm.dispose();
  core.dispose();
  bgm.setGamePaused(false);
  assert.equal(timers.size, 0);
  bgm.start();
  assert.equal(timers.size, 1);
});

test('audio: late resume completion after pause is immediately suspended again', async (t) => {
  const { core, ctx, bgm } = fixture(t);
  ctx.state = 'suspended';
  let completeResume = () => {};
  ctx.resume = () => new Promise<void>(resolve => {
    completeResume = () => { ctx.state = 'running'; resolve(); };
  });
  core.resumeIfNeeded();
  bgm.setGamePaused(true);
  completeResume();
  await Promise.resolve();
  assert.equal(ctx.state, 'suspended');
});

test('audio: late suspend completion after foreground is resumed again', async (t) => {
  const { bgm, ctx, core } = fixture(t);
  let completeSuspend = () => {};
  ctx.suspend = () => new Promise<void>(resolve => {
    completeSuspend = () => { ctx.state = 'suspended'; resolve(); };
  });
  core.setBackgrounded(true);
  bgm.pauseForBackground();
  core.setBackgrounded(false);
  bgm.resumeFromBackground();
  completeSuspend();
  await Promise.resolve();
  assert.equal(ctx.state, 'running');
});

test('audio: browser and native lifecycle releases are independent', async (t) => {
  const { bgm, timers, ctx } = fixture(t);
  bgm.start();
  bgm.pauseForBackground('native');
  bgm.pauseForBackground('document');
  bgm.resumeFromBackground('document');
  assert.equal(timers.size, 0);
  assert.equal(ctx.state, 'suspended');
  bgm.resumeFromBackground('native');
  assert.equal(timers.size, 1);
  await Promise.resolve();
  assert.equal(ctx.state, 'running');
  bgm.pauseForBackground('document');
  bgm.pauseForBackground('native');
  bgm.resumeFromBackground('native');
  assert.equal(timers.size, 0);
  assert.equal(ctx.state, 'suspended');
  bgm.resumeFromBackground('document');
  await Promise.resolve();
  assert.equal(timers.size, 1);
  assert.equal(ctx.state, 'running');
});

test('audio: traffic cooldown is not consumed during background', (t) => {
  const { core } = fixture(t);
  const amb = new AmbiencePlayer(core, () => {});
  let sounds = 0;
  core.tone = () => { sounds++; };
  core.noiseBurst = () => { sounds++; };
  const vehicle = { kind: 'motor' as const, proximity: 1 };
  core.setBackgrounded(true);
  amb.updateTraffic(2, true, vehicle);
  assert.equal(sounds, 0);
  core.setBackgrounded(false);
  amb.updateTraffic(2, true, vehicle);
  assert.equal(sounds, 2);
});

test('BGM: phase change waits for a downbeat and restarts the new theme, mute stops scheduling', (t) => {
  const mood = { timeOfDay: 8, isRaining: false };
  const { core, ctx, bgm, timers } = fixture(t, mood);
  const morning = getBgmPhaseConfig('morning');
  const rain = getBgmPhaseConfig('rain');
  const warmth: number[] = [];
  const pitches: number[] = [];
  core.setBgmWarmth = (hz) => { warmth.push(hz); };
  core.tone = (freq, duration) => {
    assert.ok(Number.isFinite(freq) && freq >= 20 && freq < 10000);
    assert.ok(Number.isFinite(duration) && duration > 0);
    pitches.push(freq);
  };
  core.noiseBurst = () => {};
  bgm.start();
  const tick = () => { for (const fn of timers.values()) fn(); };
  tick();
  assert.deepEqual(warmth, [morning.warmthHz]);
  assert.ok(pitches.includes(morning.phraseA[0]));
  mood.isRaining = true;
  for (let beat = 1; beat < 4; beat++) {
    ctx.currentTime = morning.beatSec * beat;
    tick();
    assert.deepEqual(warmth, [morning.warmthHz]);
  }
  pitches.length = 0;
  ctx.currentTime = morning.beatSec * 4;
  tick();
  assert.deepEqual(warmth, [morning.warmthHz, rain.warmthHz]);
  assert.ok(pitches.includes(rain.phraseA[0]));
  pitches.length = 0;
  core.settings.muted = true;
  ctx.currentTime += rain.beatSec * 2;
  tick();
  assert.equal(pitches.length, 0);
});

test('audio: loading kos menjadwalkan musik lebih awal tanpa mengulang setelah resume dan masuk game', (t) => {
  const { core, bgm, ctx, timers } = fixture(t);
  const scheduled: number[] = [];
  core.tone = (_hz, _dur, _type, _vol, delay = 0) => { scheduled.push(ctx.currentTime + delay); };
  core.noiseBurst = () => {};
  const tick = () => timers.forEach(fn => fn());
  bgm.start();
  tick();
  const initial = scheduled.length;
  bgm.setLoadingKos(true);
  tick();
  assert.ok(scheduled.length > initial);
  assert.ok(Math.max(...scheduled) > 6);
  const buffered = scheduled.length;
  bgm.pauseForBackground();
  bgm.resumeFromBackground();
  bgm.setLoadingKos(false);
  bgm.start();
  ctx.currentTime = 6;
  tick();
  assert.equal(timers.size, 1);
  assert.equal(scheduled.length, buffered);
});

test('BGM memberi dua birama untuk ambience dan kembali tepat di ketukan pertama', (t) => {
  const { core, ctx, bgm, timers } = fixture(t);
  const { beatSec } = getBgmPhaseConfig('morning');
  let voices = 0;
  core.tone = () => { voices++; };
  core.noiseBurst = () => { voices++; };
  bgm.start();
  for (let i = 0; i <= 136; i++) {
    voices = 0;
    ctx.currentTime = i * beatSec;
    for (const tick of timers.values()) tick();
    if (i >= 128 && i < 136) assert.equal(voices, 0);
    if (i === 96 || i === 136) assert.ok(voices > 0);
  }
});
