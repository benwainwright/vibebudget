import { answerFromSamples } from './answer-from-samples.ts';
import { ForgottenStorage } from './forgotten-storage.ts';

const replace = (owner: object, replacements: Readonly<Record<string, unknown>>) => {
  for (const [name, value] of Object.entries(replacements)) {
    Object.defineProperty(owner, name, { configurable: true, writable: true, value });
  }
};

const NO_WORKER = {
  getRegistration: () => Promise.resolve(),
  get ready() {
    return Promise.reject(new Error('Notifications can’t be turned on from Storybook.'));
  },
};

const buildOwnDatabases = (databases: IDBFactory) => ({
  open: (name: string, version?: number) => databases.open(`storybook.${name}`, version),
});

export function keepApartFromApp() {
  replace(globalThis, {
    localStorage: new ForgottenStorage(),
    fetch: answerFromSamples(fetch.bind(globalThis)),
    indexedDB: buildOwnDatabases(indexedDB),
  });
  replace(navigator, { serviceWorker: NO_WORKER });
  Reflect.deleteProperty(Navigator.prototype, 'setAppBadge');
}

keepApartFromApp();
