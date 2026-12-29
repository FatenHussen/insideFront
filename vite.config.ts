import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

/**
 * Where `npm run dev` forwards /api. Defaults to the local Laravel server
 * (`php artisan serve --port=8001`) so a local test never writes to live data.
 * To point at another server on purpose, set VITE_PROXY_TARGET in .env or .env.local (both git-ignored).
 */
const LOCAL_API = 'http://127.0.0.1:8001';

export default defineConfig(({ mode }) => {
  const target = loadEnv(mode, process.cwd(), 'VITE_').VITE_PROXY_TARGET || LOCAL_API;
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      port: 5173,
      // Local dev only: same-origin /api, forwarded to the API. Auth is a bearer header, so no cookie handling.
      proxy: {
        '/api': {
          target,
          changeOrigin: true,
          secure: target.startsWith('https:'),
        },
      },
    },
  };
});
