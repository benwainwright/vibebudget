import { requirePresent } from '@budget/core';
import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import { promisify } from 'node:util';

const COST_FACTOR = 32_768;
const MAX_MEMORY_BYTES = 67_108_864;
const BLOCK_SIZE = 8;
const PARALLELIZATION = 3;
const COST = { cost: COST_FACTOR, blockSize: BLOCK_SIZE, parallelization: PARALLELIZATION, maxmem: MAX_MEMORY_BYTES };
export const KEY_BYTES = 32;
export const SALT_BYTES = 16;

const deriveScryptKey = promisify<string, Buffer, number, ScryptOptions, Buffer>(scrypt);
const derive = (password: string, salt: Buffer) => deriveScryptKey(password.normalize('NFKC'), salt, KEY_BYTES, COST);

const HASH_PARTS = 3;

export const formatSavedPassword = (salt: Buffer, key: Buffer) => `scrypt.${salt.toString('base64url')}.${key.toString('base64url')}`;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  return formatSavedPassword(salt, await derive(password, salt));
}

export async function isPasswordCorrect(password: string, hash: string): Promise<boolean> {
  const [, salt, key] = hash.split('.', HASH_PARTS).map((part) => Buffer.from(part, 'base64url'));
  return timingSafeEqual(await derive(password, requirePresent(salt)), requirePresent(key));
}
