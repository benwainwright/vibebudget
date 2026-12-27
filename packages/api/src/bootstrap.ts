import { createApp } from './app.ts';
import { BankService } from './bank-service/bank-service.ts';
import { BankWatch } from './bank-watch/bank-watch.ts';
import { memoryStore, type WatchStore } from './bank-watch/store.ts';
import type { Config } from './config.ts';
import { openDatabase } from './db/open-database.ts';
import { MonzoClient } from './monzo/client.ts';
import { MonzoProvider } from './monzo/provider.ts';
import { People, type Person } from './people.ts';
import { Repository } from './repository/repository.ts';
import { EncryptedTokenStore } from './token-store.ts';

export const createWatch = (config: Config, store: WatchStore): BankWatch | null =>
  config.monzo &&
  new BankWatch({ store, secret: config.authSecret, client: new MonzoClient(config.monzo) });

interface MonzoForInput {
  person: Person;
  people: People;
  repository: Repository;
  config: Config;
}

function monzoFor({ person, people, repository, config }: MonzoForInput): MonzoProvider | null {
  const own =
    people.me(person).ownMonzoClient === null ? config.monzo : people.monzoClientOf(person);
  if (!own) {
    return null;
  }
  const client = new MonzoClient({
    apiUrl: config.monzo?.apiUrl,
    authUrl: config.monzo?.authUrl,
    ...own,
  });
  return new MonzoProvider({
    client,
    tokens: new EncryptedTokenStore(repository.bankLinks, config.authSecret),
  });
}

interface BootstrapInput {
  config: Config;
  migrationsFolder: string;
  watch?: BankWatch | null;
}

export async function bootstrap({
  config,
  migrationsFolder,
  watch = createWatch(config, memoryStore()),
}: BootstrapInput) {
  const database = await openDatabase(config.databaseUrl, migrationsFolder);
  const people = new People({
    db: database.db,
    appPassword: config.appPassword,
    authSecret: config.authSecret,
  });
  await people.ensureOwner(config.adminName);
  const app = createApp({
    people,
    openBudget: async (person) => {
      const schema = people.budgetOf(person);
      const repository = new Repository(
        schema === null ? database.db : await database.openBudget(schema),
      );
      return {
        repository,
        bank: new BankService({
          repository,
          monzo: monzoFor({ person, people, repository, config }),
        }),
      };
    },
    watch,
    authSecret: config.authSecret,
    cronSecret: config.cronSecret,
    publicUrl: config.publicUrl,
    buildId: config.buildId,
  });
  return { app, close: () => database.close() };
}
