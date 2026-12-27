import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { shouldUseAlphaWebm } from '../src/ui/introReveal.ts';
import { openingVolume } from '../src/ui/introFilm.ts';

describe('introReveal browser detection', () => {
  it('uses WebM VP9 alpha on Chrome Desktop & Android Chrome when supported', () => {
    const chromeWin =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    const chromeAndroid =
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
    const firefox =
      'Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0';

    assert.equal(shouldUseAlphaWebm(chromeWin, 0, 'probably'), true);
    assert.equal(shouldUseAlphaWebm(chromeAndroid, 5, 'probably'), true);
    assert.equal(shouldUseAlphaWebm(firefox, 0, 'maybe'), true);
  });

  it('falls back to WebP on iPhone, iPad, iOS Chrome, and macOS Safari', () => {
    const iphoneSafari =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
    const ipadDesktopUa =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
    const iosChrome =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1';
    const macSafari =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15';

    assert.equal(shouldUseAlphaWebm(iphoneSafari, 5, 'probably'), false);
    assert.equal(shouldUseAlphaWebm(ipadDesktopUa, 5, 'probably'), false);
    assert.equal(shouldUseAlphaWebm(iosChrome, 5, 'probably'), false);
    assert.equal(shouldUseAlphaWebm(macSafari, 0, 'probably'), false);
  });

  it('falls back to WebP when VP9 codec is unsupported', () => {
    const chromeWin =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    assert.equal(shouldUseAlphaWebm(chromeWin, 0, ''), false);
  });

  it('index.html starts directly with Baby Ze studio stage (no boot-loader) and animated Juragan Kampung stage', () => {
    const html = readFileSync(resolve('index.html'), 'utf8');
    assert.doesNotMatch(html, /id="boot-loader"/);
    assert.match(html, /id="intro-overlay" class="intro-overlay show"/);
    assert.match(html, /id="intro-stage-studio"/);
    assert.match(html, /id="intro-babyze-media"/);
    assert.match(html, /id="intro-stage-game"/);
    assert.match(html, /class="intro-sunburst"/);
    assert.match(html, /class="intro-logo-shimmer"/);
    assert.doesNotMatch(html, /moonton/i);
  });
});


describe('volume film saat game dibuka', () => {
  const read = (prefs: object) => openingVolume({ getItem: () => JSON.stringify(prefs) });
  it('mengikuti volume utama dan musik walau efek suara dimatikan', () => {
    assert.equal(read({ master: 0.5, bgm: 0.25, sfx: 0 }), 0.125);
    assert.equal(read({ master: 2, bgm: -1 }), 0);
  });
  it('menjaga mode bisu dan gagal dengan aman jika preferensi tidak terbaca', () => {
    assert.equal(read({ muted: true, master: 1, bgm: 1 }), 0);
    assert.equal(openingVolume({ getItem: () => '{' }), 0);
    assert.equal(openingVolume({ getItem: () => { throw new Error('blocked'); } }), 0);
  });
});
