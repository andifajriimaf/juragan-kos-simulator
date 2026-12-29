import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DirectionalLight, LessEqualCompare, LinearFilter, PCFShadowMap,
  RedFormat, UnsignedIntType, VSMShadowMap,
} from 'three';
import { prepareSunShadowTarget } from '../src/world/sunShadowTarget.ts';

test('market PCF preserves the original depth sampler and reuses its target', () => {
  const shadow = new DirectionalLight().shadow;
  shadow.mapSize.set(1024, 1024);
  prepareSunShadowTarget(shadow, PCFShadowMap, false);
  const target = shadow.map;
  assert.ok(target);
  assert.equal(target.width, 1024);
  assert.equal(target.height, 1024);
  assert.equal(target.texture.format, RedFormat);
  const depth = target.depthTexture;
  assert.ok(depth);
  assert.equal(depth.type, UnsignedIntType);
  assert.equal(depth.compareFunction, LessEqualCompare);
  assert.equal(depth.minFilter, LinearFilter);
  assert.equal(depth.magFilter, LinearFilter);
  assert.equal(depth.renderTarget, target);
  prepareSunShadowTarget(shadow, PCFShadowMap, false);
  assert.equal(shadow.map, target);
  target.dispose();
});

test('other shadow modes remain renderer-managed', () => {
  const shadow = new DirectionalLight().shadow;
  prepareSunShadowTarget(shadow, VSMShadowMap, false);
  assert.equal(shadow.map, null);
  prepareSunShadowTarget(shadow, PCFShadowMap, true);
  assert.equal(shadow.map, null);
});
