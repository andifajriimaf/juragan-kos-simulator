import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrivalCamera, CUES, HomecomingTimeline } from '../src/ui/intro/homecoming/timeline.ts';
import { renderIntroLetterModalHtml } from '../src/ui/modals/introLetterModal.ts';

test('Kepulangan: jam sinematik menunggu ketukan di meja, surat, pilihan, dan pintu', () => {
  const film = new HomecomingTimeline(false, false);
  const watch = () => {
    for (let i = 0; i < 900; ++i) film.tick(1 / 30);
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

test('Kamera kedatangan bergerak kontinu sampai teras termasuk saat ojol pergi', () => {
  const a: number[] = [], b: number[] = [];
  for (let i = 1; i <= 660; i++) {
    arrivalCamera((i - 1) / 60, a);
    arrivalCamera(i / 60, b);
    for (const j of [0, 3]) {
      assert.ok(Math.hypot(b[j] - a[j], b[j + 1] - a[j + 1], b[j + 2] - a[j + 2]) < 0.1);
    }
    assert.ok(Math.abs(b[6] - a[6]) < 0.1);
  }
});

test('Intro mengikuti waktu layar normal dan membatasi loncatan setelah render macet', () => {
  for (const fps of [24, 30, 60, 120]) {
    const film = new HomecomingTimeline(false, false);
    for (let i = 0; i < fps * 5; i++) film.tick(1 / fps);
    assert.ok(Math.abs(film.time - 5) < 1e-9);
    film.tick(0.8);
    assert.ok(film.time > 5 && film.time < 5.067);
  }
});

test('FPS rendah berkelanjutan tetap mengikuti durasi adegan setelah satu frame', () => {
  const film = new HomecomingTimeline(false, false);
  for (let i = 0; i < 50; i++) film.tick(0.1);
  assert.ok(film.time > 4.96 && film.time <= 5);
  film.advance('arrival');
  film.advance('desk');
  film.tick(0.5);
  assert.ok(film.time < CUES.wake + 0.067);
});
