import './steady-clock.ts';
import './css-modules.ts';
import 'fake-indexeddb/auto';
import * as matchers from '@testing-library/jest-dom/matchers';
import { onlineManager } from '@tanstack/react-query';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, expect, vi } from 'bun:test';

expect.extend(matchers);
configure({ asyncUtilTimeout: 5000 });

Object.defineProperties(globalThis, {
  matchMedia: {
    writable: true,
    value: (query: string) => ({
      matches: query.includes('min-width'),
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
      public observe = () => undefined;
      public unobserve = () => undefined;
      public disconnect = () => undefined;
    },
  },
  getComputedStyle: { value: getComputedStyle, writable: true },
  fetch: { value: () => new Promise<Response>(() => undefined), writable: true, configurable: true },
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
