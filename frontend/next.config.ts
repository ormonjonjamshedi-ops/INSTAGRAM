import { existsSync, readFileSync } from 'node:fs';
import type { NextConfig } from 'next';
import { serverAddress } from './server-address';

const envPath = `${import.meta.dirname}/../backend/.env`;
const envFile = existsSync(envPath) ? readFileSync(envPath, 'utf8') : '';

const config: NextConfig = {
  // The browser asks our own site for /api/..., and Next.js passes the question to the server.
  // So the cookie of the session belongs to one site (docs/adr/0002).
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${serverAddress(process.env, envFile)}/api/:path*` }];
  },
};

export default config;
