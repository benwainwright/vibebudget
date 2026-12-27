import { hasText } from '@budget/core';
import { z } from 'zod';
import { Seal } from '#src/seal.ts';
import { isAllowedRedirect, isSameRedirect } from './redirects.ts';

const MAX_REDIRECTS = 10;
const MAX_REDIRECT_LENGTH = 300;
const MAX_CLIENT_NAME_LENGTH = 60;
const UNNAMED = 'An AI app';

export const registrationSchema = z.object({
  redirect_uris: z
    .array(z.string().max(MAX_REDIRECT_LENGTH).refine(isAllowedRedirect))
    .min(1)
    .max(MAX_REDIRECTS),
  client_name: z
    .string()
    .transform((name) => name.trim().slice(0, MAX_CLIENT_NAME_LENGTH))
    .optional(),
});

const clientSchema = z.object({ name: z.string(), redirects: z.array(z.string()) });

export type Client = z.infer<typeof clientSchema>;

export class Clients {
  private readonly seal: Seal;

  public constructor(authSecret: string) {
    this.seal = new Seal('oauth-client', authSecret);
  }

  public register({
    client_name: name,
    redirect_uris: redirects,
  }: z.infer<typeof registrationSchema>) {
    const client: Client = { name: hasText(name) ? name : UNNAMED, redirects };
    return { clientId: this.seal.close(JSON.stringify(client)), client };
  }

  public find(clientId: string, redirect: string): Client | null {
    const opened = this.seal.open(clientId);
    const client = hasText(opened) ? clientSchema.parse(JSON.parse(opened)) : null;
    return client?.redirects.some((registered) => isSameRedirect(redirect, registered)) === true
      ? client
      : null;
  }
}
