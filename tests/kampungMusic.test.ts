import test from 'node:test';
import assert from 'node:assert/strict';
import { VillageArrangement, villageSongs, signatureNote, rewardNotes } from '../src/audio/kampungMusic.ts';
import { AudioCore } from '../src/audio/core.ts';
import { SoundEffects } from '../src/audio/effects.ts';

test('motif pembuka dan jingle sewa berbagi empat nada, setiap zona punya lagu berbeda', () => {
  assert.deepEqual([0, 1, 2, 3].map(i => signatureNote('day', i)), rewardNotes.rent);
  const songs = Object.values(villageSongs);
  assert.equal(new Set(songs.map(s => s.notes.join())).size, 4);
  for (const song of songs) {
    assert.equal(song.chords.length, 8);
    assert.equal(song.notes.length, 32);
    assert.ok(song.notes.every(n => n === 0 || (n > 200 && n < 1000)));
    assert.ok(song.chords.every(c => c.length === 4 && c.every(Number.isFinite)));
  }
});

test('festival di keempat musim, lagu zona dan jeda tidak bertabrakan', () => {
  const music = new VillageArrangement();
  for (const [i, season] of ['spring','summer','autumn','winter'].entries()) {
    music.update(0, i * 10 + 7, 7, false);
    assert.equal(music.season, season);
    assert.equal(music.songAt(0, 'kos'), villageSongs.festival);
    assert.equal(music.songAt(32, 'kos'), null);
    music.update(0, i * 10 + 8, 0, false);
    assert.equal(music.songAt(0, 'kos'), null);
    for (const zone of ['kos', 'market', 'left_lot'] as const) {
      assert.equal(music.songAt(96, zone), villageSongs[zone]);
      assert.equal(music.songAt(128, zone), null);
    }
  }
});

test('aktivitas stabil saat joystick disentuh atau berhenti sejenak', () => {
  const music = new VillageArrangement();
  music.update(0.2, 1, 0, true);
  assert.equal(music.active, false);
  for (let i = 0; i < 6; i++) music.update(0.2, 1, 3, true);
  music.update(0.2, 1, 3, false);
  assert.equal(music.active, true);
  for (let i = 0; i < 30; i++) music.update(0.2, 1, 3, false);
  assert.equal(music.active, false);
});

test('jingle panen beruntun dibatasi, perayaan level tetap terdengar dan mute dihormati', () => {
  const core = new AudioCore();
  const fx = new SoundEffects(core);
  const notes: number[] = [];
  core.tone = (f, _d, _t, _v, _delay, _slide, _music, _filter, bus) => {
    assert.equal(bus, 'sfx');
    notes.push(f);
  };
  core.noiseBurst = () => {};
  fx.playHarvestPop();
  fx.playHarvestPop();
  assert.deepEqual(notes, rewardNotes.harvest);
  fx.playLevelUp();
  assert.ok(notes.includes(rewardNotes.level[5]));
  notes.length = 0;
  core.settings.muted = true;
  fx.playReward('trophy');
  assert.equal(notes.length, 0);
});
