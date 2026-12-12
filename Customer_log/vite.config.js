import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const outputDirectory = fileURLToPath(new URL('../frontend/public/customer_log', import.meta.url));

export default defineConfig({
  base: '/customer_log/',
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: resolve(outputDirectory),
    emptyOutDir: true,
  },
});
