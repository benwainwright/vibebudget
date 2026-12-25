import 'antd/dist/reset.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { AppRoutes, browserCache, Providers } from './App.tsx';
import { ErrorBoundary, Failed } from './components/ErrorBoundary.tsx';
import { watchForUpdates } from './updates.ts';

const CACHE_ID = import.meta.env.DEV ? `dev-${String(Date.now())}` : __BUILD_ID__;

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <Providers persist={browserCache(window.localStorage, CACHE_ID)}>
      <BrowserRouter useTransitions={false}>
        <ErrorBoundary fallback={<Failed title="Budget couldn’t be shown" />}>
          <AppRoutes />
        </ErrorBoundary>
      </BrowserRouter>
    </Providers>
  </StrictMode>,
);

if (import.meta.env.PROD)
  watchForUpdates(new URL(import.meta.url).pathname, () => {
    window.location.reload();
  });

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js'));
}
