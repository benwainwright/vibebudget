import type { Meta, StoryObj } from '@storybook/react-vite';
import { Route, Routes } from 'react-router';
import { AutoBudgetPage } from '#src/pages/settings/AutoBudgetPage/AutoBudgetPage.tsx';
import { NotificationsPage } from '#src/pages/settings/NotificationsPage/NotificationsPage.tsx';
import { SettingsLayout } from '#src/pages/settings/SettingsLayout/SettingsLayout.tsx';
import { Elsewhere } from '#stories/support/Elsewhere.tsx';
import { onPage } from '#stories/support/on-page.ts';

const START = '/settings/notifications';

const meta = {
  component: SettingsLayout,
  parameters: onPage({ at: START, path: '/settings/*' }),
  render: () => (
    <Routes>
      <Route element={<SettingsLayout />}>
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="auto-budget" element={<AutoBudgetPage />} />
        <Route path="*" element={<Elsewhere home={START} />} />
      </Route>
    </Routes>
  ),
} satisfies Meta<typeof SettingsLayout>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
