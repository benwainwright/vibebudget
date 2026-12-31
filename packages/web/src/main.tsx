import { requirePresent } from '@budget/core';
import 'antd/dist/reset.css';
import './styles/page.css';
import './styles/title-bar.css';
import './styles/tables.css';
import './styles/controls.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { AppRoutes } from './app/AppRoutes/AppRoutes.tsx';
import { createBrowserCache } from './app/query-client.ts';
import { Providers } from './app/Providers/Providers.tsx';
import { ErrorBoundary } from './components/core/ErrorBoundary.tsx';
import { Failed } from './components/core/Failed.tsx';
import { watchForUpdates } from './lib/updates.ts';

const CACHE_ID = import.meta.env.DEV ? `dev-${String(Date.now())}` : __BUILD_ID__;

createRoot(requirePresent(document.querySelector('#root'))).render(
  <StrictMode>
    <Providers persist={createBrowserCache(CACHE_ID)}>
      <BrowserRouter useTransitions={false}>
        <ErrorBoundary fallback={<Failed title="Budget couldn’t be shown" />}>
          <AppRoutes />
        </ErrorBoundary>
      </BrowserRouter>
    </Providers>
  </StrictMode>,
);

if (import.meta.env.PROD) {
  watchForUpdates(new URL(import.meta.url).pathname, () => {
    location.reload();
  });
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js'));
}
