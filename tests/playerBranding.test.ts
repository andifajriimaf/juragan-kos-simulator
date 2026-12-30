import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { buildBirthdayWaReply } from '../src/story/socialLifeEvents.ts';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = `${dir}/${entry.name}`;
    return entry.isDirectory() ? sourceFiles(file) : [file];
  });
}

test('teks game tidak menggunakan merek lama, termasuk plang dan judul sinematik', () => {
  const files = sourceFiles('src').filter(file => /\.(ts|css)$/.test(file));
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
