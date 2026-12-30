import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderHelpModalHtml, type HelpTab } from '../src/ui/help/helpContent.ts';

const tabs: HelpTab[] = ['kontrol', 'alur', 'etika', 'ekspansi'];

test('every help tab renders its own active tab and the replay button', () => {
  for (const tab of tabs) {
    const html = renderHelpModalHtml(tab);
    assert.match(html, new RegExp(`class="settings-tab active" data-help-tab="${tab}"`));
    assert.match(html, /id="btn-help-replay-tour"/);
    for (const other of tabs) {
      if (other === tab) continue;
      assert.doesNotMatch(html, new RegExp(`class="settings-tab active" data-help-tab="${other}"`));
    }
  }
});

test('each tab shows its own guide content', () => {
  assert.match(renderHelpModalHtml('kontrol'), /WASD/);
  assert.match(renderHelpModalHtml('alur'), /Kejar Misi Level/);
  assert.match(renderHelpModalHtml('etika'), /Izin &amp; Privasi Kamar/);
  assert.match(renderHelpModalHtml('ekspansi'), /Lantai 2 &amp; Blok B/);
});

test('unknown tab falls back to the expansion content instead of throwing', () => {
  const html = renderHelpModalHtml('lainnya' as HelpTab);
  assert.match(html, /Lantai 2 &amp; Blok B/);
});

test('guide keeps four short cards per topic and points to current menus', () => {
  for (const tab of tabs) {
    const html = renderHelpModalHtml(tab);
    const cards = [...html.matchAll(/<section class="guide-card">([\s\S]*?)<\/section>/g)];
    assert.equal(cards.length, 4);
    for (const [, card] of cards) {
      assert.ok(card.replace(/<[^>]+>/g, '').trim().split(/\s+/).length <= 28);
    }
    assert.match(html, new RegExp(`data-help-tab="${tab}" aria-pressed="true"`));
  }
  assert.match(renderHelpModalHtml('kontrol'), /Pengaturan → Kos &amp; Kamera/);
  assert.match(renderHelpModalHtml('etika'), /HP → Tagihan/);
  assert.match(renderHelpModalHtml('ekspansi'), /HP → Renovasi/);
});
