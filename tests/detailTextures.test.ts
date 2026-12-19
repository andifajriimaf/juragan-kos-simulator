import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detailNormalScale, pickDetailKind } from '../src/world/detailTextures.ts';

test('jenis detail permukaan dipilih dari roughness: kain, matte, logam', () => {
  // Kasar (kain, sprei, karpet) → anyaman kain
  assert.equal(pickDetailKind(0.96), 'weave');
  assert.equal(pickDetailKind(0.86), 'weave');
  // Sedang (plester, kayu dicat, plastik doff) → matte umum
  assert.equal(pickDetailKind(0.85), 'matte');
  assert.equal(pickDetailKind(0.78), 'matte');
  // Halus (logam, keramik, plastik mengkilap) → sikat halus
  assert.equal(pickDetailKind(0.45), 'brushed');
  assert.equal(pickDetailKind(0.18), 'brushed');
});

test('kekuatan normal map halus tapi tidak nol, terkuat di anyaman kain', () => {
  for (const kind of ['weave', 'matte', 'brushed'] as const) {
    const scale = detailNormalScale(kind);
    assert.ok(scale > 0, `${kind} harus punya tonjolan`);
    assert.ok(scale <= 0.5, `${kind} tidak boleh terlalu kasar`);
  }
  assert.ok(detailNormalScale('weave') > detailNormalScale('matte'));
  assert.ok(detailNormalScale('matte') > detailNormalScale('brushed'));
});
