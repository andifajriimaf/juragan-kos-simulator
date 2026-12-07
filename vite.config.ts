import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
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
