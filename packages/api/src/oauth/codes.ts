import { hasText, MS_PER_MINUTE } from '@budget/core';
import { createHash, randomUUID } from 'node:crypto';
import { areSecretsEqual } from '#src/auth.ts';
import { Seal } from '#src/seal.ts';

export const CODE_LASTS_MS = MS_PER_MINUTE;

export interface Grant {
  personId: string;
  clientId: string;
  clientName: string;
  redirect: string;
  challenge: string;
  canChange: boolean;
}

interface IssuedGrant extends Grant {
  tokenId: string;
  until: number;
}

export interface CodeExchange {
  code: string;
  code_verifier: string;
  client_id: string;
  redirect_uri?: string | undefined;
}

const challengeOf = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');

const isFor = (grant: Grant, exchange: CodeExchange): boolean =>
  grant.clientId === exchange.client_id &&
  grant.redirect === (exchange.redirect_uri ?? grant.redirect) &&
  areSecretsEqual(challengeOf(exchange.code_verifier), grant.challenge);

export class Codes {
  private readonly seal: Seal;
  private readonly now: () => Date;

  public constructor(authSecret: string, now: () => Date) {
    this.seal = new Seal('oauth-code', authSecret);
    this.now = now;
  }

  public issue(grant: Grant): string {
    const issued: IssuedGrant = { ...grant, tokenId: randomUUID(), until: this.now().getTime() + CODE_LASTS_MS };
    return this.seal.close(JSON.stringify(issued));
  }

  public open(exchange: CodeExchange): IssuedGrant | null {
    const opened = this.seal.open(exchange.code);
    const grant = hasText(opened) ? (JSON.parse(opened) as IssuedGrant) : null;
    return grant && this.now().getTime() <= grant.until && isFor(grant, exchange) ? grant : null;
  }
}
