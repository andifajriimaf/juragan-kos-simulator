import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveStreetNpcPortraitProfile,
  STREET_WALKER_POOL,
} from '../src/world/streetWalkers.ts';

test('every rotating street walker resolves to its exact 3D model and gender', () => {
  assert.equal(STREET_WALKER_POOL.length, 10);
  for (const w of STREET_WALKER_POOL) {
    const profile = resolveStreetNpcPortraitProfile(w.name);
    assert.equal(profile.gender, w.gender);
    assert.equal(profile.glb, w.glb);
    assert.equal(profile.glbHeight, w.glbHeight);
  }
});

test('non-walker male event NPCs resolve to male portraits instead of female pink fallback', () => {
  for (const name of [
    'Pak RT Hendra',
    'Mandor Slamet',
    'Kang Servis Keliling',
    'Tamu Tengah Malam',
    'Kolega Pak RT',
    'Vlogger Raka',
  ]) {
    const profile = resolveStreetNpcPortraitProfile(name);
    assert.equal(profile.gender, 'male', `expected male portrait for ${name}`);
    assert.ok(profile.glb.endsWith('.glb'));
  }
});

test('female event NPCs still resolve to female portraits', () => {
  for (const name of ['Bu RT', 'Mbak Dewi', 'Ibu Tetangga']) {
    const profile = resolveStreetNpcPortraitProfile(name);
    assert.equal(profile.gender, 'female', `expected female portrait for ${name}`);
  }
});
