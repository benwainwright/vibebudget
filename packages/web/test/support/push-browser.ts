import { vi } from 'vitest';

export const SUBSCRIBED_AS = {
  endpoint: 'https://push.example/phone',
  keys: { p256dh: 'key', auth: 'auth' },
};

interface BrowserOptions {
  subscribed?: boolean;
  permission?: string;
  subscribe?: () => Promise<unknown>;
}

export function pushBrowser({
  subscribed = false,
  permission = 'granted',
  subscribe,
}: BrowserOptions = {}) {
  const subscription = {
    endpoint: SUBSCRIBED_AS.endpoint,
    toJSON: () => SUBSCRIBED_AS,
    unsubscribe: vi.fn(() => Promise.resolve(true)),
  };
  let current: typeof subscription | null = subscribed ? subscription : null;
  const pushManager = {
    getSubscription: vi.fn(() => Promise.resolve(current)),
    subscribe: vi.fn(
      subscribe ??
        (() => {
          current = subscription;
          return Promise.resolve(subscription);
        }),
    ),
  };
  vi.stubGlobal('PushManager', vi.fn());
  vi.stubGlobal('Notification', { requestPermission: vi.fn(() => Promise.resolve(permission)) });
  const registration = { pushManager };
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      ready: Promise.resolve(registration),
      getRegistration: () => Promise.resolve(registration),
    },
  });
  return { pushManager, subscription, forget: () => (current = null) };
}

export function browserWithoutWorker() {
  pushBrowser();
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { ready: new Promise(() => undefined), getRegistration: () => Promise.resolve() },
  });
}

export function badgedBrowser() {
  const setAppBadge = vi.fn((_count: number) => Promise.resolve());
  Object.defineProperty(navigator, 'setAppBadge', { configurable: true, value: setAppBadge });
  return setAppBadge;
}

export function forgetBrowser() {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
  Reflect.deleteProperty(navigator, 'setAppBadge');
}
