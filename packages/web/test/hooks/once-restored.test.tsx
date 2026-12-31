import { IsRestoringProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, expect, it } from 'bun:test';
import { useOnceRestored } from '#src/app/Providers/useOnceRestored.ts';

const openingFrame = () => document.querySelector('#opening-frame');

function openedWhile({ isRestoring }: { isRestoring: boolean }) {
  const restoring = { current: isRestoring };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <IsRestoringProvider value={restoring.current}>{children}</IsRestoringProvider>
  );
  const { result, rerender } = renderHook(() => useOnceRestored(), { wrapper });
  const finish = () => {
    restoring.current = false;
    rerender();
  };
  return { result, finish };
}

beforeEach(() => {
  document.body.innerHTML = '<div id="opening-frame"></div>';
});

it('keeps the opening frame until the kept figures are back', () => {
  const { result, finish } = openedWhile({ isRestoring: true });
  expect(result.current.isRestoring).toBe(true);
  expect(openingFrame()).not.toBeNull();
  finish();
  expect(result.current.isRestoring).toBe(false);
  expect(openingFrame()).toBeNull();
});

it('manages where there is no opening frame', () => {
  openingFrame()?.remove();
  expect(openedWhile({ isRestoring: false }).result.current.isRestoring).toBe(false);
});
