import { createApp } from './app.ts';
import { BankService } from './bank-service/index.ts';
import { BankWatch, memoryStore, type WatchStore } from './bank-watch/index.ts';
import type { Config } from './config.ts';
import { openDatabase } from './db/client.ts';
import { MonzoClient } from './monzo/client.ts';
import { MonzoProvider } from './monzo/provider.ts';
import { People, type Person } from './people.ts';
import { Repository } from './repository/index.ts';
import { EncryptedTokenStore } from './token-store.ts';

/** Watches Monzo for the quick sync; null without Monzo. It needs no database. */
export const createWatch = (config: Config, store: WatchStore): BankWatch | null =>
  config.monzo && new BankWatch(store, config.authSecret, new MonzoClient(config.monzo));

/** Monzo as someone can link to it, or null when they have no client to do it with. */
function monzoFor(person: Person, people: People, repository: Repository, config: Config): MonzoProvider | null {
  // Monzo only lets a client reach the accounts of whoever made it, so everyone but the first person brings their own.
  const own = people.me(person).ownMonzoClient === null ? config.monzo : people.monzoClientOf(person);
  if (!own) return null;
  const client = new MonzoClient({ apiUrl: config.monzo?.apiUrl, authUrl: config.monzo?.authUrl, ...own });
  return new MonzoProvider(client, new EncryptedTokenStore(repository.bankLinks, config.authSecret));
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
      return { repository, bank: new BankService(repository, monzoFor(person, people, repository, config)) };
    },
    watch,
    authSecret: config.authSecret,
    cronSecret: config.cronSecret,
    publicUrl: config.publicUrl,
    buildId: config.buildId,
  });
  return { app, close: () => database.close() };
}
