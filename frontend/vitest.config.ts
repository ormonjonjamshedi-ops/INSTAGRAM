// Settings of the tests only. The site itself is built by Next.js (next.config.ts).
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const test = `${import.meta.dirname}/src/test`;

export default defineConfig({
  plugins: [react()],
  // Next.js does not run in the tests, so its links and addresses are replaced by small ones.
  resolve: { alias: { 'next/link': `${test}/next-link.tsx`, 'next/navigation': `${test}/next-navigation.ts` } },
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'] },
});
