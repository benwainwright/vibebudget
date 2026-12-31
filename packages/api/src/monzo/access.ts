import { MS_PER_SECOND, hasText } from '@budget/core';
import { BadRequestError, ReconnectRequiredError } from '#src/errors.ts';
import { HttpStatus } from '#src/http-status.ts';
import type { OAuthTokens, TokenStore } from '#src/token-store.ts';
import type { MonzoClient } from './client.ts';
import { MonzoError } from './monzo-error.ts';
import type { MonzoTokenResponse } from './types.ts';

const EXPIRY_MARGIN_MS = 60_000;

export const isForbidden = (error: unknown) => error instanceof MonzoError && error.status === HttpStatus.Forbidden;

interface MonzoAccessParts {
  client: MonzoClient;
  tokens: TokenStore;
  now: () => number;
}

interface BeginInput {
  reference: string;
  externalId: string;
  code: string | undefined;
}

export class MonzoAccess {
  private readonly held = new Map<string, OAuthTokens>();
  private readonly refreshing = new Map<string, Promise<OAuthTokens>>();
  private readonly client: MonzoClient;
  private readonly tokens: TokenStore;
  private readonly now: () => number;

  public constructor({ client, tokens, now }: MonzoAccessParts) {
    this.client = client;
    this.tokens = tokens;
    this.now = now;
  }

  public async begin({ reference, externalId, code }: BeginInput): Promise<OAuthTokens> {
    const known = await this.tokens.load(reference);
    if (known) {
      return known;
    }
    if (!hasText(code)) {
      throw new BadRequestError('Monzo didn’t send an authorisation code back.');
    }
    const tokens = this.toTokens(await this.client.exchangeCode({ code, redirectUri: externalId }));
    await this.tokens.save(reference, tokens);
    return tokens;
  }

  public async runWhileApproved<Value>(linkId: string, call: (accessToken: string) => Promise<Value>): Promise<Value> {
    try {
      return await this.withToken(linkId, call);
    } catch (error) {
      if (isForbidden(error)) {
        throw new ReconnectRequiredError(
          'Monzo stopped sharing data: it asks you to re-approve access every 90 days. Reconnect Monzo to keep syncing.',
        );
      }
      throw error;
    }
  }

  public async withToken<Value>(linkId: string, call: (accessToken: string) => Promise<Value>): Promise<Value> {
    let tokens = this.held.get(linkId) ?? (await this.readStored(linkId));
    if (this.isExpired(tokens)) {
      tokens = await this.renew(linkId, tokens);
    }
    try {
      return await call(tokens.accessToken);
    } catch (error) {
      if (!(error instanceof MonzoError && error.status === HttpStatus.Unauthorized)) {
        throw error;
      }
      const renewed = await this.renew(linkId, tokens);
      return call(renewed.accessToken);
    }
  }

  private toTokens(response: MonzoTokenResponse): OAuthTokens {
    return {
      accessToken: response.access_token,
      refreshToken: response.refresh_token,
      expiresAt: this.now() + response.expires_in * MS_PER_SECOND,
      userId: response.user_id,
    };
  }

  private isExpired(tokens: OAuthTokens): boolean {
    return tokens.expiresAt - EXPIRY_MARGIN_MS <= this.now();
  }

  private async readStored(linkId: string): Promise<OAuthTokens> {
    const tokens = await this.tokens.load(linkId);
    if (!tokens) {
      throw new ReconnectRequiredError('Monzo access is missing. Reconnect Monzo to keep syncing.');
    }
    this.held.set(linkId, tokens);
    return tokens;
  }

  private renew(linkId: string, old: OAuthTokens): Promise<OAuthTokens> {
    const underWay = this.refreshing.get(linkId);
    if (underWay) {
      return underWay;
    }
    const renewed = this.replaceOnce(linkId, old);
    this.refreshing.set(linkId, renewed);
    return renewed;
  }

  private async replaceOnce(linkId: string, old: OAuthTokens): Promise<OAuthTokens> {
    try {
      return await this.tokens.renewInTurn(linkId, () => this.replace(linkId, old));
    } finally {
      this.refreshing.delete(linkId);
    }
  }

  private async replace(linkId: string, old: OAuthTokens): Promise<OAuthTokens> {
    const stored = await this.readStored(linkId);
    if (stored.accessToken !== old.accessToken && !this.isExpired(stored)) {
      return stored;
    }
    let refreshed: OAuthTokens;
    try {
      refreshed = this.toTokens(await this.client.refresh(stored.refreshToken));
    } catch (error) {
      if (error instanceof MonzoError && (error.status === HttpStatus.BadRequest || error.status === HttpStatus.Unauthorized)) {
        throw new ReconnectRequiredError('Monzo access has ended. Reconnect Monzo to keep syncing.');
      }
      throw error;
    }
    await this.tokens.save(linkId, refreshed);
    this.held.set(linkId, refreshed);
    return refreshed;
  }
}
