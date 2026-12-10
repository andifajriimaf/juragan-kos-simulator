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
