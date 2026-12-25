import { existsSync, readFileSync } from 'node:fs';
import type { NextConfig } from 'next';
import { serverAddress } from './server-address';

const envPath = `${import.meta.dirname}/../backend/.env`;
const envFile = existsSync(envPath) ? readFileSync(envPath, 'utf8') : '';

const config: NextConfig = {
  devIndicators: false, // the round "N" button would cover our menu
  // Next.js does not add its own AGENTS.md to the project.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    proxyClientMaxBodySize: '16mb', // a video is up to 15 MB, Next.js itself allows only 10
  },

  // The live connection cannot go through Next.js, so the browser must know the address of the server (docs/adr/0005).
  env: { SERVER_ADDRESS: serverAddress(process.env, envFile) },

  // The browser asks our own site for /api/..., and Next.js passes the question to the server.
  // So the cookie of the session belongs to one site (docs/adr/0002).
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${serverAddress(process.env, envFile)}/api/:path*` }];
  },
};

export default config;
