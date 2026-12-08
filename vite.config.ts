import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: '0.0.0.0',
    port: 5173,
    // Hanya localhost + alamat IP (akses dari HP di WiFi yang sama) yang dilayani,
    // supaya dev server tidak menjawab Host header sembarang (DNS rebinding).
    allowedHosts: ['localhost', '127.0.0.1'],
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
