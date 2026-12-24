import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { triggerConstructionAnimation, type ConstructionAnimTriggerHost } from '../src/world/constructionAnimTrigger.ts';
import type { ConstructionAnimation } from '../src/world/constructionAnimation.ts';

function makeHost(calls: Array<{ kind: string; duration?: number }>): ConstructionAnimTriggerHost {
  const construction = {
    start: (_scene: THREE.Scene, kind: string, _target: unknown, _roof: unknown, _anchorY: number, _cx: number, opts?: { duration?: number }) => {
      calls.push({ kind, duration: opts?.duration });
    },
  } as unknown as ConstructionAnimation;
  return {
    scene: new THREE.Scene(),
    construction,
    starterWallMat: null,
    starterRoofMat: null,
    fasadMewahGroup: null,
    tamanMewahGroup: null,
    kolamMewahGroup: null,
    rakSepatuGroup: null,
    dispenserGroup: null,
    secondFloorGroup: null,
    roofGroup: null,
    blockBSecondFloorGroup: null,
    blockBRoof: null,
    elevatorGroup: null,
    sideBusinessGroup: null,
    blockBGroup: null,
  };
}

test('triggerConstructionAnimation memanggil start sekali (tidak rekursif) & menghormati durasi khusus', () => {
  const calls: Array<{ kind: string; duration?: number }> = [];
  const host = makeHost(calls);

  const target = triggerConstructionAnimation(host, 'cat_bangunan', 0.25);
  assert.equal(calls.length, 1, 'start harus dipanggil tepat sekali');
  assert.equal(calls[0].kind, 'cat_bangunan');
  assert.equal(calls[0].duration, 0.25, 'durasi khusus dari pemanggil wajib dipakai');
  assert.deepEqual(target, { targetX: 0, targetY: 2.0, targetZ: -3.4, radius: 13.5, height: 4.8 });

  // Tanpa durasi khusus: pakai durasi bawaan tiap jenis animasi.
  const calls2: Array<{ kind: string; duration?: number }> = [];
  triggerConstructionAnimation(makeHost(calls2), 'cat_bangunan');
  assert.equal(calls2.length, 1);
  assert.equal(calls2[0].duration, 3.2);
});
