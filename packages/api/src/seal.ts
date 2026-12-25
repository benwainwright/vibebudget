import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/** What AES-GCM works with best. */
const IV_BYTES = 12;

/** Encrypts text with AES-256-GCM, using a key made from AUTH_SECRET for one `purpose`. */
export class Seal {
  private readonly key: Buffer;

  constructor(purpose: string, secret: string) {
    this.key = createHash('sha256').update(`${purpose}:${secret}`).digest();
  }

  close(text: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
    return [iv, cipher.getAuthTag(), data].map((part) => part.toString('base64url')).join('.');
  }

  /** The text, or null when it was sealed with another secret or has been changed. */
  open(sealed: string): string | null {
    try {
      const [iv, tag, data] = sealed.split('.').map((part) => Buffer.from(part, 'base64url')) as [Buffer, Buffer, Buffer];
      const decipher = createDecipheriv('aes-256-gcm', this.key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    } catch {
      return null;
    }
  }
}
