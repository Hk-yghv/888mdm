import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const appDirectory = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, appDirectory, '');
  const apiUrl = env.VITE_API_URL || (
    command === 'build' && mode === 'production'
      ? ''
      : 'http://localhost:5000/api/partner-staff'
  );
  if (!apiUrl) {
    throw new Error('Set VITE_API_URL to the absolute Partner_staff API URL before building for production.');
  }

  return {
    root: appDirectory,
    define: {
      'import.meta.env.VITE_API_URL': JSON.stringify(apiUrl),
    },
    plugins: [react(), tailwindcss()],
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: [
        'react-icons',
        'react-router-dom',
        'exceljs',
        'html-to-image',
      ].map((packageName) => ({
        find: packageName,
        replacement: resolve(appDirectory, 'node_modules', packageName),
      })),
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
