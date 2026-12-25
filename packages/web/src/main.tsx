import 'antd/dist/reset.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { AppRoutes, browserCache, Providers } from './App.tsx';
import { ErrorBoundary, Failed } from './components/ErrorBoundary.tsx';
import { watchForUpdates } from './updates.ts';

/**
 * Cached data from another build is thrown away, since its shape may have
 * changed. The dev server keeps one build id while the code changes under it,
 * so in development the cache only lasts until the page reloads.
 */
const CACHE_ID = import.meta.env.DEV ? `dev-${String(Date.now())}` : __BUILD_ID__;

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <Providers persist={browserCache(window.localStorage, CACHE_ID)}>
      {/* Pages change at once when a link is pressed, rather than as a transition that waits on other drawing. */}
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

// Lets the app be installed, and open quickly from the home screen.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js'));
}
