import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const appDirectory = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, appDirectory, '');
  return {
    root: appDirectory,
    define: {
      'import.meta.env.VITE_API_URL': JSON.stringify(
        env.VITE_API_URL || 'http://localhost:5000/api/partner-staff',
      ),
    },
    plugins: [react(), tailwindcss()],
    resolve: {
      dedupe: ['react', 'react-dom'],
    },
    server: {
      port: 5176,
      fs: {
        allow: [fileURLToPath(new URL('..', import.meta.url))],
      },
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
    },
  };
});
