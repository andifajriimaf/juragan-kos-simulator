import { defineConfig, type Plugin } from 'vite';
import { execSync } from 'node:child_process';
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

      const appHash = crypto.createHash('sha256');
      const indexHtml = path.join(distPath, 'index.html');
      if (fs.existsSync(indexHtml)) {
        appHash.update(fs.readFileSync(indexHtml));
      }
      const assetsDir = path.join(distPath, 'assets');
      if (fs.existsSync(assetsDir)) {
        const files = fs.readdirSync(assetsDir).sort();
        for (const f of files) {
          appHash.update(f);
        }
      }
      const raw = fs.readFileSync(swPath, 'utf8');
      appHash.update(raw);
      const appTag = appHash.digest('hex').slice(0, 8);

      // Independent hash for 3D models so code-only deploys keep MODELS_CACHE intact (~28 MB)
      const modelsHash = crypto.createHash('sha256');
      // Hash isi file (bukan ukuran) supaya aset yang diganti dengan ukuran sama tetap
      // memicu cache baru dan HP tidak terus memakai model/tekstur lama.
      const walkFiles = (dir: string, onFile: (rel: string, fullPath: string) => void) => {
        if (!fs.existsSync(dir)) return;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walkFiles(full, onFile);
          } else {
            onFile(path.relative(distPath, full), full);
          }
        }
      };
      walkFiles(path.join(distPath, 'models'), (rel, fullPath) => {
        modelsHash.update(rel);
        modelsHash.update(fs.readFileSync(fullPath));
      });
      const modelsTag = modelsHash.digest('hex').slice(0, 8);

      // Hash terpisah untuk tekstur & potret: update kode tidak mengunduhnya ulang, dan ganti
      // tekstur tidak menghapus cache model 3D.
      const staticHash = crypto.createHash('sha256');
      for (const sub of ['textures', 'portraits']) {
        walkFiles(path.join(distPath, sub), (rel, fullPath) => {
          staticHash.update(rel);
          staticHash.update(fs.readFileSync(fullPath));
        });
      }
      const staticTag = staticHash.digest('hex').slice(0, 8);

      const updated = raw
        .replace(
          /const\s+APP_CACHE\s*=\s*['"][^'"]+['"]/,
          `const APP_CACHE = 'juragan-kos-app-${appTag}'`
        )
        .replace(
          /const\s+MODELS_CACHE\s*=\s*['"][^'"]+['"]/,
          `const MODELS_CACHE = 'juragan-kos-models-${modelsTag}'`
        )
        .replace(
          /const\s+STATIC_CACHE\s*=\s*['"][^'"]+['"]/,
          `const STATIC_CACHE = 'juragan-kos-static-${staticTag}'`
        );
      if (updated !== raw) {
        fs.writeFileSync(swPath, updated, 'utf8');
      }
    },
  };
}

/**
 * Git branch/short-sha at build time, shown in the on-screen environment badge.
 * CI (GitHub Actions) dan Vercel men-checkout commit dalam keadaan detached, sehingga
 * `git rev-parse --abbrev-ref HEAD` mengembalikan "HEAD" dan build dev/test ikut berlabel
 * MAIN (Mode Tes, alat cuaca, & overlay performa jadi mati di build dev). Nama branch
 * diambil dari variabel lingkungan CI lebih dulu, git hanya jadi cadangan saat build lokal.
 */
function gitStamp(): { branch: string; version: string } {
  const envBranch = (
    process.env.GITHUB_HEAD_REF ||
    process.env.GITHUB_REF_NAME ||
    process.env.VERCEL_GIT_COMMIT_REF ||
    ''
  ).trim();
  let branch = envBranch;
  let version = '';
  try {
    if (!branch) {
      const gitBranch = execSync('git rev-parse --abbrev-ref HEAD', { encoding: 'utf8' }).trim();
      branch = gitBranch && gitBranch !== 'HEAD' ? gitBranch : 'main';
    }
    try {
      version = execSync('git describe --tags --exact-match', { encoding: 'utf8' }).trim();
    } catch {
      version = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
    }
  } catch {
    version = '';
  }
  return { branch: branch || 'main', version };
}

const gitInfo = gitStamp();

export default defineConfig({
  base: './',
  define: {
    __GIT_BRANCH__: JSON.stringify(gitInfo.branch),
    __GIT_VERSION__: JSON.stringify(gitInfo.version),
  },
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
          // Preferensi pembuka jangan sampai menarik Three.js dan seluruh HP Juragan.
          if (id.includes('vite/preload-helper') || id.endsWith('/src/audio/core.ts') || id.endsWith('/src/ui/settings/motionPref.ts')) return 'boot-prefs';
          if (id.includes('node_modules/three')) return 'three';
          if (
            id.includes('/src/story/story.ts') ||
            id.includes('/src/data/data.ts') ||
            id.includes('/src/data/economyConfig.ts')
          ) {
            return 'game-content';
          }
          if (id.includes('/src/ui/phone/')) return 'phone-ui';
          // Scene samping dan builder turunannya diambil hanya via dynamic import.
          if (id.includes('/src/world/sideZone/') && !id.endsWith('/sideZonePerf.ts')) return undefined;
          if (id.includes('/src/world/')) return 'world-3d';
        },
      },
    },
  },
});
