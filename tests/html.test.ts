import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml } from '../src/ui/html.ts';

test('escapes every HTML-significant character', () => {
  assert.equal(escapeHtml(`<b>"Tom" & 'Jerry'</b>`), '&lt;b&gt;&quot;Tom&quot; &amp; &#39;Jerry&#39;&lt;/b&gt;');
});

test('handles empty and non-string values without printing null', () => {
  assert.equal(escapeHtml(undefined), '');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(0), '0');
  assert.equal(escapeHtml('Kos Berkah'), 'Kos Berkah');
});
