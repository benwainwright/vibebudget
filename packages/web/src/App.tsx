import { App as AntApp, ConfigProvider, type ThemeConfig } from 'antd';
import enGB from 'antd/locale/en_GB';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider, type PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { forgetEverything, isTokenChange, SIGNED_OUT_EVENT, tokenStore } from './api.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Layout } from './components/Layout.tsx';
import { stopPush } from './components/PushSwitch.tsx';
import { FailedPanel, PANEL_PATHS, usePageLocation } from './components/SlideIn.tsx';
import { NotificationHolder } from './notify.ts';
import { stopWaitingPotSync } from './queries.ts';
import { AccountsPage } from './pages/accounts/AccountsPage.tsx';
import { BankCallbackPage } from './pages/BankCallbackPage.tsx';
import { BudgetPage } from './pages/BudgetPage.tsx';
import { CategorisePage } from './pages/CategorisePage.tsx';
import { CoverPage } from './pages/CoverPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { ForecastPage } from './pages/forecast/ForecastPage.tsx';
import { HistoryPage } from './pages/HistoryPage.tsx';
import { MovePage } from './pages/MovePage.tsx';
import { PayeesPage } from './pages/PayeesPage.tsx';
import { ComingUpPage } from './pages/schedules/ComingUpPage.tsx';
import { PotPage } from './pages/PotPage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { DataPage } from './pages/DataPage.tsx';
import { LinkBankPage } from './pages/LinkBankPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { RecurringPage } from './pages/schedules/RecurringPage.tsx';
import { RulesPage } from './pages/RulesPage.tsx';
import { AccountPage } from './pages/settings/AccountPage.tsx';
import { UsersPage } from './pages/settings/UsersPage.tsx';
import { AccessPage } from './pages/settings/AccessPage.tsx';
import { NotificationsPage } from './pages/settings/NotificationsPage.tsx';
import { PotsPage } from './pages/settings/PotsPage.tsx';
import { SettingsLayout } from './pages/settings/SettingsLayout.tsx';
import { SettingsPage } from './pages/settings/SettingsPage.tsx';
import { AddTransactionPage } from './pages/AddTransactionPage.tsx';
import { TransactionsPage } from './pages/transactions/TransactionsPage.tsx';

/** Ant Design's standard theme. */
const theme: ThemeConfig = {};
/** Unit tests skip animations, so dialogs and menus open and close at once. */
const testTheme: ThemeConfig = { token: { motion: false } };
const THEMES = { default: theme, test: testTheme };

interface ProvidersProps {
  children: ReactNode;
  /** "test" turns off animations, for unit tests. */
  env?: 'default' | 'test';
  /** Where to save the cache between visits. Left out, nothing is saved. */
  persist?: PersistOptions;
}

type PersistOptions = Omit<PersistQueryClientOptions, 'queryClient'>;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Data is shown from the cache straight away and refreshed in the background
 * once it is a minute old. The cache is kept for a day.
 */
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: true, staleTime: 60_000, gcTime: DAY_MS } },
  });
}

/** Saves the cache in the browser, so the app opens with your data already on screen. */
export const browserCache = (storage: Storage, buster: string): PersistOptions => ({
  persister: createSyncStoragePersister({ storage, key: 'budget.cache', throttleTime: 500 }),
  maxAge: DAY_MS,
  buster,
});

export function Providers({ children, env = 'default', persist }: ProvidersProps) {
  const [client] = useState(createQueryClient);
  return (
    // jsdom has no layout, so lists render whole in tests rather than virtually.
    <ConfigProvider theme={THEMES[env]} locale={enGB} virtual={env !== 'test'}>
      <AntApp>
        <NotificationHolder />
        {persist ? (
          <PersistQueryClientProvider client={client} persistOptions={persist}>
            {children}
          </PersistQueryClientProvider>
        ) : (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        )}
      </AntApp>
    </ConfigProvider>
  );
}

/** Sends an old address to where its page is now, keeping what it asked for, such as which payee. */
function Moved({ to }: { to: string }) {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: to, search, hash }} replace />;
}

/** Where pages were before they moved, mostly into Settings, for bookmarks and older links. */
const MOVED = {
  rules: '/settings/rules',
  payees: '/settings/payees',
  scheduled: '/settings/scheduled',
  recurring: '/settings/scheduled',
  categories: '/budget',
  'settings/categories': '/budget',
  data: '/settings/data',
};

/** What auto budget did is now part of the history, but older notifications still open its own page. */
function OldAutoBudgetPage() {
  const params = new URLSearchParams(useLocation().search);
  params.set('show', 'auto');
  return <Navigate to={`/history?${params}`} replace />;
}

export function AppRoutes() {
  const [signedIn, setSignedIn] = useState(() => tokenStore.get() !== null);
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  const page = usePageLocation();

  useEffect(() => {
    const signedOut = () => {
      // Or it would move money for whoever signs in next.
      stopWaitingPotSync(queryClient);
      queryClient.clear();
      setSignedIn(false);
    };
    // Someone signed out, or in as someone else, in another tab: what's here may not be theirs.
    const inAnotherTab = (event: StorageEvent) => {
      if (!isTokenChange(event)) return;
      if (tokenStore.get() === null) {
        signedOut();
        return;
      }
      stopWaitingPotSync(queryClient);
      void queryClient.resetQueries();
      setSignedIn(true);
    };
    window.addEventListener(SIGNED_OUT_EVENT, signedOut);
    window.addEventListener('storage', inAnotherTab);
    return () => {
      window.removeEventListener(SIGNED_OUT_EVENT, signedOut);
      window.removeEventListener('storage', inAnotherTab);
    };
  }, [queryClient]);

  if (!signedIn) {
    return (
      <LoginPage
        onSignedIn={() => {
          setSignedIn(true);
        }}
      />
    );
  }

  const signOut = () => {
    // Nothing of yours stays in the browser once you sign out, or goes on arriving there.
    stopPush();
    stopWaitingPotSync(queryClient);
    queryClient.clear();
    forgetEverything();
    setSignedIn(false);
  };

  return (
    <>
      <Routes location={page}>
        <Route element={<Layout onSignOut={signOut} />}>
          <Route index element={<DashboardPage />} />
          <Route path="budget" element={<BudgetPage />} />
          <Route path="budget/:month" element={<BudgetPage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="auto-budget" element={<OldAutoBudgetPage />} />
          <Route path="accounts" element={<AccountsPage />} />
          <Route path="accounts/link" element={<LinkBankPage />} />
          <Route path="bank/callback" element={<BankCallbackPage />} />
          <Route path="transactions" element={<TransactionsPage />} />
          <Route path="scheduled/coming-up" element={<ComingUpPage />} />
          <Route path="forecast" element={<ForecastPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="pots/:accountId/:potId" element={<PotPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="settings" element={<SettingsLayout />}>
            <Route path="scheduled" element={<RecurringPage />} />
            <Route path="rules" element={<RulesPage />} />
            <Route path="payees" element={<PayeesPage />} />
            <Route path="pots" element={<PotsPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="data" element={<DataPage />} />
            <Route path="access" element={<AccessPage />} />
            <Route path="account" element={<AccountPage />} />
            <Route path="users" element={<UsersPage />} />
          </Route>
          {Object.entries(MOVED).map(([from, to]) => (
            <Route key={from} path={from} element={<Moved to={to} />} />
          ))}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      {/* Editors that slide in over whichever page they were opened from. */}
      <ErrorBoundary fallback={<FailedPanel />} resetKey={pathname}>
        <Routes>
          <Route path={PANEL_PATHS.cover} element={<CoverPage />} />
          <Route path={PANEL_PATHS.move} element={<MovePage />} />
          <Route path={PANEL_PATHS.categorise} element={<CategorisePage />} />
          <Route path={PANEL_PATHS.add} element={<AddTransactionPage />} />
          <Route path="*" element={null} />
        </Routes>
      </ErrorBoundary>
    </>
  );
}
