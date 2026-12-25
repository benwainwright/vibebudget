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
import { People, type Person } from './people.ts';
import { Repository } from './repository/index.ts';
import { EncryptedTokenStore } from './token-store.ts';

/** Watches Monzo for the quick sync; null without Monzo. It needs no database. */
export const createWatch = (config: Config, store: WatchStore): BankWatch | null =>
  config.monzo && new BankWatch(store, config.authSecret, new MonzoClient(config.monzo));

/** The bank providers someone can link with, the first being the default on the linking page. */
function providersFor(person: Person, people: People, repository: Repository, config: Config): BankProvider[] {
  const providers: BankProvider[] = [];
  // Monzo only lets a client reach the accounts of whoever made it, so everyone but the first person brings their own.
  const own = people.me(person).ownMonzoClient === null ? config.monzo : people.monzoClientOf(person);
  if (own) {
    const client = new MonzoClient({ apiUrl: config.monzo?.apiUrl, authUrl: config.monzo?.authUrl, ...own });
    providers.push(new MonzoProvider(client, new EncryptedTokenStore(repository, config.authSecret)));
  }
  if (config.enableBanking) providers.push(new EnableBankingProvider(new EnableBankingClient(config.enableBanking)));
  if (config.gocardless) providers.push(new GoCardlessProvider(new GoCardlessClient(config.gocardless)));
  return providers;
}

/** Wires the app together from configuration. */
export async function bootstrap(config: Config, migrationsFolder: string, watch = createWatch(config, memoryStore())) {
  const database = await openDatabase(config.databaseUrl, migrationsFolder);
  const people = new People(database.db, config.appPassword, config.authSecret);
  await people.ensureOwner(config.adminName);
  const app = createApp({
    people,
    openBudget: async (person) => {
      const schema = people.budgetOf(person);
      const repository = new Repository(schema === null ? database.db : await database.openBudget(schema));
      return { repository, bank: new BankService(repository, providersFor(person, people, repository, config)) };
    },
    watch,
    authSecret: config.authSecret,
    cronSecret: config.cronSecret,
    publicUrl: config.publicUrl,
    buildId: config.buildId,
  });
  return { app, close: database.close };
}
