import { expect, it } from 'vitest';
import { redact } from '../src/core/redact.js';

it('[001-AC26] keeps the reason and hides a password with a raw % sign', () => {
  const url = 'postgresql://lahza_user:50%off@db.example.com/lahza_main';
  const clean = redact('P1000: wrong password 50%off for lahza_user at db.example.com', url);
  expect(clean).toBe('P1000: wrong password *** for *** at ***');
});
