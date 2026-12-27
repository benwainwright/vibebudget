import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { Elsewhere } from './Elsewhere.tsx';

interface AtAddressProperties {
  readonly at: string;
  readonly path: string | null;
  readonly children: ReactNode;
}

export function AtAddress({ at, path, children }: AtAddressProperties) {
  return (
    <MemoryRouter initialEntries={[at]}>
      {path === null ? (
        children
      ) : (
        <Routes>
          <Route path={path} element={children} />
          <Route path="*" element={<Elsewhere home={at} />} />
        </Routes>
      )}
    </MemoryRouter>
  );
}
