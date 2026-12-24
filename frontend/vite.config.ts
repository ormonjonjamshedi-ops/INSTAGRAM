import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
  // The server and the site read the same PORT from backend/.env.
  const port = loadEnv(mode, `${import.meta.dirname}/../backend`, 'PORT').PORT || '3000';

  return {
    plugins: [react(), tailwindcss()],
    server: { port: 5173, strictPort: true, proxy: { '/api': `http://localhost:${port}` } },
    test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'], passWithNoTests: true },
  };
});
