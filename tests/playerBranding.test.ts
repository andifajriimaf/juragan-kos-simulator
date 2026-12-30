import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { buildBirthdayWaReply } from '../src/story/socialLifeEvents.ts';

test('teks game tidak menggunakan merek lama, termasuk plang dan judul sinematik', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter(file => /\.(ts|css)$/.test(file))
    .map(file => 'src/' + file);
  for (const file of ['index.html', ...files]) {
    // Kunci lama tetap dibaca agar progres dan favorit pemain tidak terputus.
    const source = readFileSync(file, 'utf8')
      .replace("'koskita-saves'", "''")
      .replace("'koskita.phone.favoriteTasks.v1'", "''");
    const matches = source.split('\n').filter(line =>
      !/^\s*(?:\/\/|\/\*|\*)/.test(line) && /\bKosKita\b/i.test(line)
    );
    assert.deepEqual(matches, [], file);
  }
});

test('ucapan ulang tahun warga memakai nama kos pilihan pemain', () => {
  assert.match(buildBirthdayWaReply('Pak RT Hendra', true, 'Kos Melati'), /Kos Melati/);
  assert.match(buildBirthdayWaReply('Pak RT Hendra', true, '  '), /kos Juragan/);
});
