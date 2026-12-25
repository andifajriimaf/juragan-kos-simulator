import test from 'node:test';
import assert from 'node:assert/strict';
import { RenderFpsCounter, formatPerfStatsLine, type PerfStats } from '../src/ui/perfOverlay.ts';

const BASE: PerfStats = {
  fps: 30,
  calls: 120,
  triangles: 45_000,
  geometries: 300,
  textures: 40,
  heapMb: 128.5,
  bootMs: 3_200,
  dayMs: 42.4,
  preset: 'standar',
};

test('formatPerfStatsLine merangkum FPS, draw call, memori, dan timing', () => {
  const line = formatPerfStatsLine(BASE);
  assert.match(line, /FPS 30/);
  assert.match(line, /120 call/);
  assert.match(line, /45k tri/);
  assert.match(line, /geo 300/);
  assert.match(line, /tex 40/);
  assert.match(line, /128\.5 MB/);
  assert.match(line, /3\.20 s/);
  assert.match(line, /42 ms/);
  assert.match(line, /standar/);
});

test('formatPerfStatsLine memakai tanda pisah saat data belum tersedia', () => {
  const line = formatPerfStatsLine({ ...BASE, heapMb: null, bootMs: null, dayMs: null });
  assert.match(line, /heap –/);
  assert.match(line, /boot –/);
  assert.match(line, /ganti hari –/);
});

test('FPS mengukur waktu asli termasuk frame lambat di bawah 20 FPS', () => {
  const counter = new RenderFpsCounter();
  for (let i = 0; i < 5; i++) counter.record(0.1);
  assert.equal(counter.fps, 10);
  counter.record(0);
  for (let i = 0; i < 16; i++) counter.record(1 / 32);
  assert.equal(counter.fps, 32);
});
