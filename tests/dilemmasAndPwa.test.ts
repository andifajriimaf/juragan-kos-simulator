import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DILEMMA_CARDS } from '../src/story/dilemmas.ts';

test('semua kartu dilema punya id unik, teks lengkap, dan minDay valid', () => {
  assert.ok(DILEMMA_CARDS.length >= 14);
  const seen = new Set<string>();
  for (const card of DILEMMA_CARDS) {
    assert.ok(card.id.length > 0);
    assert.ok(!seen.has(card.id), `duplicate dilemma id: ${card.id}`);
    seen.add(card.id);
    assert.ok(card.title.trim().length > 0);
    assert.ok(card.speaker.trim().length > 0);
    assert.ok(card.text.trim().length > 0);
    assert.ok(card.minDay >= 1);
    assert.ok(card.optionA.label.trim().length > 0 && card.optionA.outcome.trim().length > 0);
    assert.ok(card.optionB.label.trim().length > 0 && card.optionB.outcome.trim().length > 0);
  }
});

test('manifest PWA siap APK (standalone landscape + ikon 192 & 512)', () => {
  const raw = fs.readFileSync('public/manifest.json', 'utf8');
  const manifest = JSON.parse(raw) as {
    name?: string;
    display?: string;
    orientation?: string;
    icons?: Array<{ sizes?: string }>;
  };
  assert.ok(manifest.name && manifest.name.length > 0);
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.orientation, 'landscape');
  const sizes = new Set((manifest.icons ?? []).map((i) => i.sizes));
  assert.ok(sizes.has('192x192'));
  assert.ok(sizes.has('512x512'));
});

test('manifest PWA mengirim kredensial pada preview Vercel yang dilindungi SSO', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const manifestLink = html.match(/<link\b[^>]*\brel="manifest"[^>]*>/i)?.[0] ?? '';
  assert.match(manifestLink, /\bhref="\.\/manifest\.json"/i);
  assert.match(manifestLink, /\bcrossorigin="use-credentials"/i);
});
