// Fixture khusus pengujian. Gunakan markup, CSS, state awal dan komponen asli tanpa boot WebGL.
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';

import { phoneFixtureViewports } from './e2e-viewports.ts';

export async function checkPhone(cdp, { includeDesktop = false } = {}) {
  const html = readFileSync('index.html', 'utf8')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
    .replace('</body>', '<script type="module" src="/scripts/phone-fixture.mjs"></script></body>');
  const server = await createServer({
    configFile: false,
    server: { host: '127.0.0.1', port: 0, hmr: false, open: false },
    plugins: [{
      name: 'phone-fixture',
      configureServer(vite) {
        vite.middlewares.use('/phone-test.html', (_req, res) => {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(html);
        });
      },
    }],
  });
  try {
    await server.listen();
    await cdp.navigate(`http://127.0.0.1:${server.httpServer.address().port}/phone-test.html`);
    await cdp.waitFor('typeof window.testPhone === "function"', 'fixture HP', 45000);
    for (const [width, height] of phoneFixtureViewports(includeDesktop)) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width, height, deviceScaleFactor: 1, mobile: width < 1200,
        screenOrientation: { type: 'landscapePrimary', angle: width < 1200 ? 90 : 0 },
      });
      await cdp.send('Emulation.setTouchEmulationEnabled', {
        enabled: width < 1200,
        ...(width < 1200 ? { maxTouchPoints: 5 } : {}),
      });
      for (const large of [false, true]) {
        const label = `${width}×${height} teks ${large ? 'besar' : 'normal'}`;
        const result = await cdp.eval(`testPhone(${large}, ${width}, ${height}).catch(e => ({error: e.stack || String(e)}))`);
        if (result.error) throw new Error(label + ' ' + result.error);
        console.log(`✓ HP ${label} · ${result.count} aplikasi · Back WA → daftar → beranda → game`);
      }
    }
  } finally {
    await server.close();
  }
}
