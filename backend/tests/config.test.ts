import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/core/config.js';

describe('config', () => {
  it('[001-AC29] missing setting stops the server and prints only its name', () => {
    expect(() => loadConfig({ TEST_DATABASE_URL: 'postgresql://u:secret@host/db' })).toThrow(
      new Error('Missing required setting: DATABASE_URL'),
    );
  });

  it('[001-AC29] an invalid setting is named without its value', () => {
    expect(() => loadConfig({ DATABASE_URL: 'x', PORT: 'secret' })).toThrow(new Error('Invalid setting: PORT'));
  });

  it('[001-AC29] uses port 3000 by default', () => {
    expect(loadConfig({ DATABASE_URL: 'x' })).toEqual({ databaseUrl: 'x', port: 3000, appOrigin: 'http://localhost:5173' });
  });

  it('[001-AC29] an empty PORT means the default port', () => {
    expect(loadConfig({ DATABASE_URL: 'x', PORT: '' }).port).toBe(3000);
  });

  it('[002-AC19] the address of the site must start with http:// or https://', () => {
    for (const address of ['localhost:5173', 'lahza.example', 'ftp://lahza.example']) {
      expect(() => loadConfig({ DATABASE_URL: 'x', APP_ORIGIN: address })).toThrow(new Error('Invalid setting: APP_ORIGIN'));
    }
    expect(loadConfig({ DATABASE_URL: 'x', APP_ORIGIN: 'https://lahza.example/' }).appOrigin).toBe('https://lahza.example');
  });

  it('[027-AC10] the mail works only with both settings, none means no codes', () => {
    const base = { DATABASE_URL: 'x' };
    expect(loadConfig({ ...base, BREVO_API_KEY: ' key ', MAIL_FROM: 'a@example.com' }).mail).toEqual({ apiKey: 'key', from: 'a@example.com' });
    expect(loadConfig({ ...base, BREVO_API_KEY: '', MAIL_FROM: '' }).mail).toBeUndefined();
    expect(() => loadConfig({ ...base, BREVO_API_KEY: 'secret' })).toThrow(new Error('Missing required setting: MAIL_FROM'));
    expect(() => loadConfig({ ...base, MAIL_FROM: 'a@example.com' })).toThrow(new Error('Missing required setting: BREVO_API_KEY'));
    expect(() => loadConfig({ ...base, BREVO_API_KEY: 'secret', MAIL_FROM: 'nobody' })).toThrow(new Error('Invalid setting: MAIL_FROM'));
  });
});
