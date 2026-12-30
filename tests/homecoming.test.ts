import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CUES, HomecomingTimeline } from '../src/ui/intro/homecoming/timeline.ts';
import { renderIntroLetterModalHtml } from '../src/ui/modals/introLetterModal.ts';

test('Kepulangan: jam sinematik menunggu ketukan di meja, surat, pilihan, dan pintu', () => {
  const film = new HomecomingTimeline(false, false);
  const watch = () => {
    for (let i = 0; i < 120; ++i) film.tick(0.25);
  };
  assert.equal(film.step, 'arrival');
  watch();
  assert.equal(film.time, CUES.wake);
  film.advance('door');
  assert.equal(film.step, 'desk');
  film.advance('desk');
  film.advance('desk');
  assert.equal(film.step, 'approach');
  watch();
  assert.equal(film.step, 'letter');
  film.advance('letter');
  watch();
  assert.equal(film.step, 'choices');
  film.advance('choices');
  watch();
  assert.equal(film.step, 'door');
  film.advance('door');
  assert.equal(film.step, 'departure');
  watch();
  assert.equal(film.step, 'greeting');
  assert.equal(film.time, CUES.greeting);
});

test('Lewati dan kurangi animasi tidak menerima pilihan secara otomatis', () => {
  for (const reduced of [true, false]) {
    const film = new HomecomingTimeline(false, reduced);
    if (!reduced) film.advance('arrival');
    assert.equal(film.step, 'desk');
    film.advance('desk');
    if (!reduced) film.advance('approach');
    film.tick(0);
    assert.equal(film.step, 'letter');
    film.advance('letter');
    film.advance('choices');
    film.advance('door');
    if (!reduced) film.advance('departure');
    film.tick(0);
    assert.equal(film.step, 'greeting');
  }
});

test('Save setelah memilih bakat dilanjutkan di pintu tanpa mengulang bonus', () => {
  const film = new HomecomingTimeline(true, false);
  assert.equal(film.step, 'door');
  assert.equal(film.time, CUES.leave);
  film.advance('choices');
  assert.equal(film.step, 'door');
});

test('Buku menampilkan surat sebelum bakat dan alasan pulang, tanpa tombol lama', () => {
  const html = renderIntroLetterModalHtml('Rani <b>', 'cekatan');
  assert.match(html, /Rani &lt;b&gt;/);
  assert.ok(html.indexOf('Simpan surat') < html.indexOf('data-trait'));
  assert.doesNotMatch(html, /Masuk ke Halaman Kos/);
});
