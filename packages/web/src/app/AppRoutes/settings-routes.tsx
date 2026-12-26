import { Route } from 'react-router';
import { SettingsLayout } from '#src/pages/settings/SettingsLayout/SettingsLayout.tsx';
import { AccountsPage } from '#src/pages/AccountsPage/AccountsPage.tsx';
import { LinkBankPage } from '#src/pages/LinkBankPage/LinkBankPage.tsx';
import { RecurringPage } from '#src/pages/RecurringPage/RecurringPage.tsx';
import { RulesPage } from '#src/pages/RulesPage/RulesPage.tsx';
import { PayeesPage } from '#src/pages/PayeesPage/PayeesPage.tsx';
import { PotsPage } from '#src/pages/settings/PotsPage.tsx';
import { AutoBudgetPage } from '#src/pages/settings/AutoBudgetPage/AutoBudgetPage.tsx';
import { NotificationsPage } from '#src/pages/settings/NotificationsPage/NotificationsPage.tsx';
import { DataPage } from '#src/pages/DataPage/DataPage.tsx';
import { AccessPage } from '#src/pages/settings/AccessPage.tsx';
import { AccountPage } from '#src/pages/settings/AccountPage/AccountPage.tsx';
import { UsersPage } from '#src/pages/settings/UsersPage/UsersPage.tsx';

export const SETTINGS_ROUTES = (
  <Route path="settings" element={<SettingsLayout />}>
    <Route path="accounts" element={<AccountsPage />} />
    <Route path="accounts/link" element={<LinkBankPage />} />
    <Route path="scheduled" element={<RecurringPage />} />
    <Route path="rules" element={<RulesPage />} />
    <Route path="payees" element={<PayeesPage />} />
    <Route path="pots" element={<PotsPage />} />
    <Route path="auto-budget" element={<AutoBudgetPage />} />
    <Route path="notifications" element={<NotificationsPage />} />
    <Route path="data" element={<DataPage />} />
    <Route path="access" element={<AccessPage />} />
    <Route path="account" element={<AccountPage />} />
    <Route path="users" element={<UsersPage />} />
  </Route>
);
