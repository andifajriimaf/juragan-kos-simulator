import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  makeSpeakerIconDataUrl,
  resolveNonHumanSpeakerIcon,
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

test('non-human speakers resolve to themed icons instead of human portraits', () => {
  assert.equal(resolveNonHumanSpeakerIcon('Anjing Pug')?.emoji, '🐶');
  assert.equal(resolveNonHumanSpeakerIcon('Catatan Keuangan')?.emoji, '📒');
  assert.equal(resolveNonHumanSpeakerIcon('Berita Kampung')?.emoji, '📰');
  assert.equal(resolveNonHumanSpeakerIcon('Pengumuman PLN RT 04')?.emoji, '⚡');
  assert.equal(resolveNonHumanSpeakerIcon('Pak RT Hendra'), null);
  const url = makeSpeakerIconDataUrl('🐶', '#fef3c7');
  assert.ok(url.startsWith('data:image/svg+xml;charset=utf-8,'));
});

test('street walkers never reuse signature NPC GLBs or collide with Pak RT Hendra name', () => {
  const reservedSignatureGlbs = [
    'pak_rw.glb',
    'bu-dewi.glb',
    'juragan-somad.glb',
    'pemilik-pria.glb',
    'pemilik-wanita.glb',
    'laundry-staff.glb',
    'montir-staff.glb',
    'ojol-smooth.glb',
    'warung-pecel-lele.glb',
  ];
  const seenGlbs = new Set<string>();
  for (const w of STREET_WALKER_POOL) {
    assert.ok(!w.name.toLowerCase().includes('hendra'), `street walker ${w.name} must not collide with Pak RT Hendra`);
    for (const reserved of reservedSignatureGlbs) {
      assert.ok(!w.glb.includes(reserved), `street walker ${w.name} must not use reserved GLB ${reserved}`);
    }
    assert.ok(!seenGlbs.has(w.glb), `street walker ${w.name} shares duplicate GLB ${w.glb}`);
    seenGlbs.add(w.glb);
  }
});
