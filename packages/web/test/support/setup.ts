import './steady-clock.ts';
import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { onlineManager } from '@tanstack/react-query';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

configure({ asyncUtilTimeout: 5000 });

Object.defineProperties(globalThis, {
  matchMedia: {
    writable: true,
    value: (query: string) => ({
      matches: /min-width/.test(query),
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  },
  ResizeObserver: {
    writable: true,
    configurable: true,
    value: class {
      public observe() {}
      public unobserve() {}
      public disconnect() {}
    },
  },
  getComputedStyle: { value: getComputedStyle, writable: true },
  fetch: {
    value: () => new Promise<Response>(() => undefined),
    writable: true,
    configurable: true,
  },
});
Element.prototype.checkVisibility = () => true;
Element.prototype.scrollIntoView = () => undefined;
HTMLElement.prototype.checkVisibility = () => true;
Element.prototype.scrollIntoView = () => undefined;

afterEach(() => {
  cleanup();
  localStorage.clear();
  onlineManager.setOnline(true);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
