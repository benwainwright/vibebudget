import { createHash, createECDH } from 'node:crypto';
import type { PushSender } from './types.ts';
import { sendNotification } from 'web-push';
import { SECONDS_PER_DAY } from '@budget/core';

export function vapidKeys(authSecret: string): { publicKey: string; privateKey: string } {
  const privateKey = createHash('sha256').update(`vapid:${authSecret}`).digest();
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(privateKey);
  return {
    publicKey: ecdh.getPublicKey().toString('base64url'),
    privateKey: privateKey.toString('base64url'),
  };
}

export function webPushSender(authSecret: string): PushSender {
  const { publicKey, privateKey } = vapidKeys(authSecret);
  return async ({ subscription, payload, origin }) => {
    await sendNotification(subscription, payload, {
      vapidDetails: {
        subject: origin.startsWith('https:') ? origin : 'mailto:budget@example.com',
        publicKey,
        privateKey,
      },
      TTL: SECONDS_PER_DAY,
    });
  };
}
