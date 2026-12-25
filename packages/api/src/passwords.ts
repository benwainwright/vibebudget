import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import { promisify } from 'node:util';

const COST_FACTOR = 32_768;
/** Room for the 32 MiB it needs, twice over. */
const MAX_MEMORY_BYTES = 67_108_864;
/** As OWASP advises for scrypt with 32 MiB of memory. */
const COST = { N: COST_FACTOR, r: 8, p: 3, maxmem: MAX_MEMORY_BYTES };
export const KEY_BYTES = 32;
export const SALT_BYTES = 16;

const scryptKey = promisify<string, Buffer, number, ScryptOptions, Buffer>(scrypt);
const derive = (password: string, salt: Buffer) => scryptKey(password.normalize('NFKC'), salt, KEY_BYTES, COST);

export const savedPassword = (salt: Buffer, key: Buffer) => `scrypt.${salt.toString('base64url')}.${key.toString('base64url')}`;

/** What to keep of a password: enough to check it, but not to read it. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  return savedPassword(salt, await derive(password, salt));
}

export async function passwordMatches(password: string, hash: string): Promise<boolean> {
  const [, salt, key] = hash.split('.') as [string, string, string];
  return timingSafeEqual(await derive(password, Buffer.from(salt, 'base64url')), Buffer.from(key, 'base64url'));
}
