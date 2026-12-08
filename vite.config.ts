import { defineConfig, type Plugin } from 'vite';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

/** Collects this machine's local IPv4 addresses so phones on the same WiFi LAN can connect without disabling host checks. */
function getLanIpv4Hosts(): string[] {
  const hosts = new Set<string>(['localhost', '127.0.0.1']);
  try {
    const ifaces = os.networkInterfaces();
    for (const entries of Object.values(ifaces)) {
      if (!entries) continue;
      for (const entry of entries) {
        if (entry.family === 'IPv4' && !entry.internal && entry.address) {
          hosts.add(entry.address);
        }
      }
    }
  } catch {
    // Fallback to localhost only if interface enumeration is unavailable
  }
  return Array.from(hosts);
}

/**
 * Automatically stamps dist/sw.js with a content-derived CACHE_NAME hash on every production build
 * so releases never serve stale JS/CSS bundles even if public/sw.js was not manually bumped.
 */
function autoVersionServiceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'auto-version-sw',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
    },
    closeBundle() {
      const distPath = path.resolve(process.cwd(), outDir);
      const swPath = path.join(distPath, 'sw.js');
      if (!fs.existsSync(swPath)) return;

      const hash = crypto.createHash('sha256');
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        hash.update(fs.readFileSync(indexHtml));
      }
      const assetsDir = path.join(distPath, 'assets');
      if (fs.existsSync(assetsDir)) {
        const files = fs.readdirSync(assetsDir).sort();
        for (const f of files) {
          hash.update(f);
        }
      }
      const modelsDir = path.join(distPath, 'models');
      const walkModels = (dir: string) => {
        if (!fs.existsSync(dir)) return;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walkModels(full);
          } else {
            const st = fs.statSync(full);
            hash.update(`${path.relative(distPath, full)}:${st.size}`);
          }
        }
      };
      walkModels(modelsDir);
      const raw = fs.readFileSync(swPath, 'utf8');
      hash.update(raw);
      const versionTag = hash.digest('hex').slice(0, 8);
      const updated = raw.replace(
        /const\s+CACHE_NAME\s*=\s*['"][^'"]+['"]/,
        `const CACHE_NAME = 'juragan-kos-${versionTag}'`
      );
      if (updated !== raw) {
        fs.writeFileSync(swPath, updated, 'utf8');
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [autoVersionServiceWorker()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    // Hanya localhost + IP LAN WiFi mesin ini yang dilayani,
    // supaya HP di WiFi yang sama bisa mengakses dev server tanpa membuka DNS rebinding.
    allowedHosts: getLanIpv4Hosts(),
  },
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
          if (
            id.includes('/src/story.ts') ||
            id.includes('/src/data.ts') ||
            id.includes('/src/economyConfig.ts')
          ) {
            return 'game-content';
          }
          if (id.includes('/src/ui/JuraganPhoneUI.ts')) return 'phone-ui';
        },
      },
    },
  },
});
