// Passwords are never stored. We store a hash: it is easy to make and almost impossible to turn back.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const strength = { N: 2 ** 14, r: 8, p: 5 };
const HASH_LENGTH = 64;

/** The result looks like this: "salt:hash". */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16); // because of the salt, equal passwords have different hashes
  const hash = await makeHash(password, salt);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

export async function isPasswordRight(password: string, stored: string): Promise<boolean> {
  const [salt = '', hash = ''] = stored.split(':');
  const expected = Buffer.from(hash, 'hex');
  const actual = await makeHash(password, Buffer.from(salt, 'hex'));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** Works as long as a real check, so nobody learns from the time that the email is unknown. */
export async function pretendToCheck(password: string): Promise<void> {
  await makeHash(password, randomBytes(16));
}

function makeHash(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, HASH_LENGTH, strength, (error, hash) => (error ? reject(error) : resolve(hash)));
  });
}
