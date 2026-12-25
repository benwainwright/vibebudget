import { useState, useEffect } from 'react';
import { tokenStore, isTokenChange, SIGNED_OUT_EVENT, forgetEverything } from '../../api/token-store.ts';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, Routes, Route, Navigate } from 'react-router';
import { usePageLocation } from '../../components/SlideIn/usePanelRoute.ts';
import { stopWaitingPotSync } from '../../pot-sync/schedule-pot-sync.ts';
import { LoginPage } from '../../pages/LoginPage/LoginPage.tsx';
import { stopPush } from '../../lib/push.ts';
import { Layout } from '../../components/Layout/Layout.tsx';
import { DashboardPage } from '../../pages/DashboardPage/DashboardPage.tsx';
import { BudgetPage } from '../../pages/BudgetPage/BudgetPage.tsx';
import { HistoryPage } from '../../pages/HistoryPage/HistoryPage.tsx';
import { OldAutoBudgetPage } from '../OldAutoBudgetPage/OldAutoBudgetPage.tsx';
import { AccountsPage } from '../../pages/AccountsPage/AccountsPage.tsx';
import { LinkBankPage } from '../../pages/LinkBankPage/LinkBankPage.tsx';
import { BankCallbackPage } from '../../pages/BankCallbackPage/BankCallbackPage.tsx';
import { TransactionsPage } from '../../pages/TransactionsPage/TransactionsPage.tsx';
import { ComingUpPage } from '../../pages/ComingUpPage/ComingUpPage.tsx';
import { ForecastPage } from '../../pages/ForecastPage/ForecastPage.tsx';
import { ReportsPage } from '../../pages/ReportsPage/ReportsPage.tsx';
import { PotPage } from '../../pages/PotPage/PotPage.tsx';
import { SettingsPage } from '../../pages/settings/SettingsPage/SettingsPage.tsx';
import { SettingsLayout } from '../../pages/settings/SettingsLayout/SettingsLayout.tsx';
import { RecurringPage } from '../../pages/RecurringPage/RecurringPage.tsx';
import { RulesPage } from '../../pages/RulesPage/RulesPage.tsx';
import { PayeesPage } from '../../pages/PayeesPage/PayeesPage.tsx';
import { PotsPage } from '../../pages/settings/PotsPage/PotsPage.tsx';
import { NotificationsPage } from '../../pages/settings/NotificationsPage/NotificationsPage.tsx';
import { DataPage } from '../../pages/DataPage/DataPage.tsx';
import { AccessPage } from '../../pages/settings/AccessPage/AccessPage.tsx';
import { AccountPage } from '../../pages/settings/AccountPage/AccountPage.tsx';
import { UsersPage } from '../../pages/settings/UsersPage/UsersPage.tsx';
import { MOVED } from '../Moved/moved-pages.ts';
import { Moved } from '../Moved/Moved.tsx';
import { ErrorBoundary } from '../../components/ErrorBoundary/ErrorBoundary.tsx';
import { FailedPanel } from '../../components/FailedPanel/FailedPanel.tsx';
import { PANEL_PATHS } from '../../components/SlideIn/panel-paths.ts';
import { CoverPage } from '../../pages/CoverPage/CoverPage.tsx';
import { MovePage } from '../../pages/MovePage/MovePage.tsx';
import { CategorisePage } from '../../pages/CategorisePage/CategorisePage.tsx';
import { AddTransactionPage } from '../../pages/AddTransactionPage/AddTransactionPage.tsx';

export function AppRoutes() {
  const [signedIn, setSignedIn] = useState(() => tokenStore.get() !== null);
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  const page = usePageLocation();

  useEffect(() => {
    const signedOut = () => {
      stopWaitingPotSync(queryClient);
      queryClient.clear();
      setSignedIn(false);
    };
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
    globalThis.addEventListener(SIGNED_OUT_EVENT, signedOut);
    globalThis.addEventListener('storage', inAnotherTab);
    return () => {
      globalThis.removeEventListener(SIGNED_OUT_EVENT, signedOut);
      globalThis.removeEventListener('storage', inAnotherTab);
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
