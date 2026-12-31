import { requirePresent } from '@budget/core';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const IV_BYTES = 12;

export class Seal {
  private readonly key: Buffer;

  public constructor(purpose: string, secret: string) {
    this.key = createHash('sha256').update(`${purpose}:${secret}`).digest();
  }

  public close(text: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
    return [iv, cipher.getAuthTag(), data].map((part) => part.toString('base64url')).join('.');
  }

  public open(sealed: string): string | null {
    try {
      const [iv, tag, data] = sealed.split('.').map((part) => Buffer.from(part, 'base64url'));
      const decipher = createDecipheriv('aes-256-gcm', this.key, requirePresent(iv));
      decipher.setAuthTag(requirePresent(tag));
      return Buffer.concat([decipher.update(requirePresent(data)), decipher.final()]).toString('utf8');
    } catch {
      return null;
    }
  }
}
