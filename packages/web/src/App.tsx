import { MantineProvider, createTheme } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider, type PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { SIGNED_OUT_EVENT, tokenStore } from './api.ts';
import { Layout } from './components/Layout.tsx';
import { AccountsPage } from './pages/AccountsPage.tsx';
import { BankCallbackPage } from './pages/BankCallbackPage.tsx';
import { BudgetPage } from './pages/BudgetPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { PayeesPage } from './pages/PayeesPage.tsx';
import { CategoriesPage } from './pages/CategoriesPage.tsx';
import { PotPage } from './pages/PotPage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { DataPage } from './pages/DataPage.tsx';
import { LinkBankPage } from './pages/LinkBankPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { RecurringPage } from './pages/RecurringPage.tsx';
import { RulesPage } from './pages/RulesPage.tsx';
import { TransactionsPage } from './pages/TransactionsPage.tsx';

const theme = createTheme({ primaryColor: 'teal', defaultRadius: 'md', fontFamily: 'Inter, system-ui, sans-serif' });

interface ProvidersProps {
  children: ReactNode;
  /** "test" turns off Mantine transitions and portals, for unit tests. */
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
    <MantineProvider theme={theme} env={env}>
      <Notifications position="top-right" />
      {persist ? (
        <PersistQueryClientProvider client={client} persistOptions={persist}>
          {children}
        </PersistQueryClientProvider>
      ) : (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      )}
    </MantineProvider>
  );
}

export function AppRoutes() {
  const [signedIn, setSignedIn] = useState(() => tokenStore.get() !== null);
  const queryClient = useQueryClient();

  useEffect(() => {
    const signOut = () => {
      queryClient.clear();
      setSignedIn(false);
    };
    window.addEventListener(SIGNED_OUT_EVENT, signOut);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, signOut);
  }, [queryClient]);

  if (!signedIn) {
    return <LoginPage onSignedIn={() => setSignedIn(true)} />;
  }

  const signOut = () => {
    tokenStore.clear();
    // Nothing of yours stays in the browser once you sign out.
    queryClient.clear();
    setSignedIn(false);
  };

  return (
    <Routes>
      <Route element={<Layout onSignOut={signOut} />}>
        <Route index element={<DashboardPage />} />
        <Route path="budget" element={<BudgetPage />} />
        <Route path="budget/:month" element={<BudgetPage />} />
        <Route path="accounts" element={<AccountsPage />} />
        <Route path="accounts/link" element={<LinkBankPage />} />
        <Route path="bank/callback" element={<BankCallbackPage />} />
        <Route path="transactions" element={<TransactionsPage />} />
        <Route path="rules" element={<RulesPage />} />
        <Route path="payees" element={<PayeesPage />} />
        <Route path="scheduled" element={<RecurringPage />} />
        <Route path="recurring" element={<Navigate to="/scheduled" replace />} />
        <Route path="categories" element={<CategoriesPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="pots/:accountId/:potId" element={<PotPage />} />
        <Route path="data" element={<DataPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
