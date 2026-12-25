import { Route } from 'react-router';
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

export const SETTINGS_ROUTES = (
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
);
