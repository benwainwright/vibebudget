import { useQueryClient } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { Providers } from '#src/app/Providers/Providers.tsx';
import { mockApi } from './harness.tsx';

interface RunOptions {
  path?: string;
  at?: string;
  routes?: Record<string, unknown>;
}

const nextTurn = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

export function runHook<Value>(
  useIt: () => Value,
  { path = '/', at = '*', routes = {} }: RunOptions = {},
) {
  const api = mockApi(routes);
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <Providers env="test">
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={at} element={children} />
          <Route path="*" element={children} />
        </Routes>
      </MemoryRouter>
    </Providers>
  );
  const { result, rerender, unmount } = renderHook(
    () => ({ value: useIt(), queryClient: useQueryClient(), location: useLocation() }),
    {
      wrapper,
    },
  );
  return {
    api,
    rerender,
    unmount,
    current: () => result.current.value,
    queryClient: result.current.queryClient,
    address: () => `${result.current.location.pathname}${result.current.location.search}`,
    act: async (change: (value: Value) => unknown) => {
      await act(async () => {
        await change(result.current.value);
        await nextTurn();
      });
    },
  };
}

export const submitted = () => ({ preventDefault: () => undefined }) as never;
