import { createApp } from './app.ts';
import { BankService } from './bank-service.ts';
import type { Config } from './config.ts';
import { openDatabase } from './db/client.ts';
import { GoCardlessClient } from './gocardless/client.ts';
import { Repository } from './repository.ts';

/** Wires the app together from configuration. */
export async function bootstrap(config: Config, migrationsFolder: string) {
  const database = await openDatabase(config.databaseUrl, migrationsFolder);
  const repository = new Repository(database.db);
  const gocardless = config.gocardless ? new GoCardlessClient(config.gocardless) : null;
  const app = createApp({
    repository,
    bank: new BankService(repository, gocardless),
    appPassword: config.appPassword,
    authSecret: config.authSecret,
    cronSecret: config.cronSecret,
  });
  return { app, close: database.close };
}
