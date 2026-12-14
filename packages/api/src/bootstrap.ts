import { createApp } from './app.ts';
import { BankService } from './bank-service.ts';
import type { Config } from './config.ts';
import { openDatabase } from './db/client.ts';
import type { BankProvider } from './bank-provider.ts';
import { EnableBankingClient } from './enablebanking/client.ts';
import { EnableBankingProvider } from './enablebanking/provider.ts';
import { GoCardlessClient } from './gocardless/client.ts';
import { GoCardlessProvider } from './gocardless/provider.ts';
import { Repository } from './repository.ts';

/** Wires the app together from configuration. */
export async function bootstrap(config: Config, migrationsFolder: string) {
  const database = await openDatabase(config.databaseUrl, migrationsFolder);
  const repository = new Repository(database.db);
  // Enable Banking comes first, so it is the default when both are set up.
  const providers: BankProvider[] = [];
  if (config.enableBanking) providers.push(new EnableBankingProvider(new EnableBankingClient(config.enableBanking)));
  if (config.gocardless) providers.push(new GoCardlessProvider(new GoCardlessClient(config.gocardless)));
  const app = createApp({
    repository,
    bank: new BankService(repository, providers),
    appPassword: config.appPassword,
    authSecret: config.authSecret,
    cronSecret: config.cronSecret,
  });
  return { app, close: database.close };
}
