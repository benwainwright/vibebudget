import { MantineProvider, createTheme } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { SIGNED_OUT_EVENT, tokenStore } from './api.ts';
import { Layout } from './components/Layout.tsx';
import { AccountsPage } from './pages/AccountsPage.tsx';
import { BankCallbackPage } from './pages/BankCallbackPage.tsx';
import { BudgetPage } from './pages/BudgetPage.tsx';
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
}

export function Providers({ children, env = 'default' }: ProvidersProps) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } }),
  );
  return (
    <MantineProvider theme={theme} env={env}>
      <Notifications position="top-right" />
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </MantineProvider>
  );
}

export function AppRoutes() {
  const [signedIn, setSignedIn] = useState(() => tokenStore.get() !== null);

  useEffect(() => {
    const signOut = () => setSignedIn(false);
    window.addEventListener(SIGNED_OUT_EVENT, signOut);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, signOut);
  }, []);

  if (!signedIn) {
    return <LoginPage onSignedIn={() => setSignedIn(true)} />;
  }

  const signOut = () => {
    tokenStore.clear();
    setSignedIn(false);
  };

  return (
    <Routes>
      <Route element={<Layout onSignOut={signOut} />}>
        <Route index element={<BudgetPage />} />
        <Route path="budget/:month" element={<BudgetPage />} />
        <Route path="accounts" element={<AccountsPage />} />
        <Route path="accounts/link" element={<LinkBankPage />} />
        <Route path="bank/callback" element={<BankCallbackPage />} />
        <Route path="transactions" element={<TransactionsPage />} />
        <Route path="rules" element={<RulesPage />} />
        <Route path="recurring" element={<RecurringPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
