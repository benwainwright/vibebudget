import { Route } from 'react-router';
import { DashboardPage } from '#src/pages/DashboardPage/DashboardPage.tsx';
import { BudgetPage } from '#src/pages/BudgetPage/BudgetPage.tsx';
import { HistoryPage } from '#src/pages/HistoryPage/HistoryPage.tsx';
import { OldAutoBudgetPage } from '#src/app/OldAutoBudgetPage/OldAutoBudgetPage.tsx';
import { BankCallbackPage } from '#src/pages/BankCallbackPage/BankCallbackPage.tsx';
import { ConnectPage } from '#src/pages/ConnectPage/ConnectPage.tsx';
import { TransactionsPage } from '#src/pages/TransactionsPage/TransactionsPage.tsx';
import { ComingUpPage } from '#src/pages/ComingUpPage/ComingUpPage.tsx';
import { ForecastPage } from '#src/pages/ForecastPage/ForecastPage.tsx';
import { ReportsPage } from '#src/pages/ReportsPage/ReportsPage.tsx';
import { ReviewPage } from '#src/pages/ReviewPage/ReviewPage.tsx';
import { PotPage } from '#src/pages/PotPage/PotPage.tsx';
import { SettingsPage } from '#src/pages/settings/SettingsPage/SettingsPage.tsx';
import { NotFoundPage } from '#src/pages/NotFoundPage.tsx';
import { MOVED } from '#src/app/Moved/moved-pages.ts';
import { Moved } from '#src/app/Moved/Moved.tsx';
import { OnlyAMonth } from './OnlyAMonth.tsx';
import { SETTINGS_ROUTES } from './settings-routes.tsx';

export const PAGE_ROUTES = (
  <>
    <Route index element={<DashboardPage />} />
    <Route path="budget" element={<BudgetPage />} />
    <Route
      path="budget/:month"
      element={
        <OnlyAMonth>
          <BudgetPage />
        </OnlyAMonth>
      }
    />
    <Route path="review" element={<ReviewPage />} />
    <Route path="history" element={<HistoryPage />} />
    <Route path="auto-budget" element={<OldAutoBudgetPage />} />
    <Route path="bank/callback" element={<BankCallbackPage />} />
    <Route path="connect" element={<ConnectPage />} />
    <Route path="transactions" element={<TransactionsPage />} />
    <Route path="scheduled/coming-up" element={<ComingUpPage />} />
    <Route path="forecast" element={<ForecastPage />} />
    <Route path="reports" element={<ReportsPage />} />
    <Route path="pots/:accountId/:potId" element={<PotPage />} />
    <Route path="settings" element={<SettingsPage />} />
    {SETTINGS_ROUTES}
    {Object.entries(MOVED).map(([from, to]) => (
      <Route key={from} path={from} element={<Moved to={to} />} />
    ))}
    <Route path="*" element={<NotFoundPage />} />
  </>
);
