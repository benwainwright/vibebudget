import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'bun:test';
import { useReadersChoices } from '#src/app/Providers/useReadersChoices.ts';
import { buildTheme } from '#src/app/theme.ts';

const PHONE_FONT = '-apple-system-body';

const onScreen = ({ matching = '', text }: { readonly matching?: string; readonly text: number }) => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matching !== '' && query.includes(matching),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  vi.stubGlobal('getComputedStyle', (element: HTMLElement) => ({
    fontSize: element.style.fontSize.length > 0 ? element.style.fontSize : `${String(text)}px`,
  }));
};

const XHTML = 'http://www.w3.org/1999/xhtml';

const make = (tag: string) => document.createElementNS(XHTML, tag);

const onApplePhone = () => {
  vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
    const element = make(tag);
    if (tag === 'span') {
      Object.defineProperty(element, 'style', { value: { font: PHONE_FONT, fontSize: '' } });
    }
    return element;
  });
};

afterEach(() => {
  document.documentElement.removeAttribute('style');
});

describe('useReadersChoices', () => {
  it('follows the text size set in the browser, as it changes', () => {
    onScreen({ text: 16 });
    const { result, unmount } = renderHook(useReadersChoices);
    expect(result.current).toEqual({ textScale: 1, isStill: false });
    onScreen({ text: 24 });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current.textScale).toBe(1.5);
    expect(document.documentElement).not.toHaveAttribute('style');
    unmount();
  });

  it('follows the text size set on an iPhone, up to twice as big', () => {
    onApplePhone();
    onScreen({ matching: 'pointer: coarse', text: 17 });
    expect(renderHook(useReadersChoices).result.current.textScale).toBe(1);
    onScreen({ matching: 'pointer: coarse', text: 53 });
    expect(renderHook(useReadersChoices).result.current.textScale).toBe(2);
    expect(document.documentElement).toHaveStyle({ fontSize: '32px' });
    expect(document.querySelectorAll('span')).toHaveLength(0);
  });

  it('takes the usual text size where the browser gives none', () => {
    onScreen({ text: 16 });
    vi.stubGlobal('getComputedStyle', () => ({ fontSize: '' }));
    expect(renderHook(useReadersChoices).result.current.textScale).toBe(1);
  });

  it('knows when things should keep still', () => {
    onScreen({ matching: 'reduced-motion', text: 16 });
    expect(renderHook(useReadersChoices).result.current.isStill).toBe(true);
  });
});

describe('themeFor', () => {
  it('grows text and controls together, and stops moving only when asked', () => {
    expect(buildTheme({ textScale: 1, isStill: false }).token).toMatchObject({ fontSize: 14, controlHeight: 32 });
    expect(buildTheme({ textScale: 1, isStill: false }).token).not.toHaveProperty('motion');
    expect(buildTheme({ textScale: 2, isStill: true }).token).toMatchObject({ fontSize: 28, controlHeight: 64, motion: false });
  });
});
