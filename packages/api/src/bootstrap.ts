import { createApp } from './app.ts';
import { BankService } from './bank-service.ts';
import { BankWatch, memoryStore, type WatchStore } from './bank-watch.ts';
import type { Config } from './config.ts';
import { openDatabase } from './db/client.ts';
import type { BankProvider } from './bank-provider.ts';
import { EnableBankingClient } from './enablebanking/client.ts';
import { EnableBankingProvider } from './enablebanking/provider.ts';
import { GoCardlessClient } from './gocardless/client.ts';
import { GoCardlessProvider } from './gocardless/provider.ts';
import { MonzoClient } from './monzo/client.ts';
import { MonzoProvider } from './monzo/provider.ts';
import { Repository } from './repository/index.ts';
import { EncryptedTokenStore } from './token-store.ts';

/** Watches Monzo for the quick sync; null without Monzo. It needs no database. */
export const createWatch = (config: Config, store: WatchStore): BankWatch | null =>
  config.monzo && new BankWatch(store, config.authSecret, new MonzoClient(config.monzo));

/** Wires the app together from configuration. */
export async function bootstrap(config: Config, migrationsFolder: string, watch = createWatch(config, memoryStore())) {
  const database = await openDatabase(config.databaseUrl, migrationsFolder);
  const repository = new Repository(database.db);
  // The first one configured is the default on the linking page.
  const providers: BankProvider[] = [];
  if (config.monzo) {
    providers.push(new MonzoProvider(new MonzoClient(config.monzo), new EncryptedTokenStore(repository, config.authSecret)));
  }
  if (config.enableBanking) providers.push(new EnableBankingProvider(new EnableBankingClient(config.enableBanking)));
  if (config.gocardless) providers.push(new GoCardlessProvider(new GoCardlessClient(config.gocardless)));
  const app = createApp({
    repository,
    bank: new BankService(repository, providers),
    watch,
    appPassword: config.appPassword,
    authSecret: config.authSecret,
    cronSecret: config.cronSecret,
    publicUrl: config.publicUrl,
    buildId: config.buildId,
  });
  return { app, close: database.close };
}
