import { DEFAULT_NOTIFICATION_SETTINGS } from '@budget/core';
import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useNotificationChoices } from '#src/pages/settings/NotificationsPage/NotificationChoices/useNotificationChoices.ts';
import { mockApi, renderApp } from '#test/support/harness.tsx';
import { runHook } from '#test/support/run-hook.tsx';

const quiet = { ...DEFAULT_NOTIFICATION_SETTINGS, bills: { notify: false, badge: true } };

describe('useNotificationChoices', () => {
  it('changes one side of one kind straight away, keeping the other', async () => {
    let saved = quiet;
    const hook = runHook(useNotificationChoices, {
      routes: {
        'GET /api/settings/notifications': () => saved,
        'PUT /api/settings/notifications/bills': ({ body }: { body: typeof saved.bills }) => {
          saved = { ...saved, bills: body };
          return saved;
        },
      },
    });
    expect(hook.current()).toMatchObject({
      isReady: false,
      settings: DEFAULT_NOTIFICATION_SETTINGS,
    });
    await waitFor(() => {
      expect(hook.current()).toMatchObject({ isReady: true, settings: quiet });
    });
    await hook.act(({ change }) => {
      change('bills', { badge: false });
    });
    expect(hook.current().settings.bills).toEqual({ notify: false, badge: false });
    expect(hook.api.bodies('PUT', '/api/settings/notifications/bills')).toEqual([
      { notify: false, badge: false },
    ]);
  });
});

describe('the Notifications page', () => {
  it('has a notification switch and a badge switch for each kind', async () => {
    const api = mockApi({
      'GET /api/settings/notifications': quiet,
      'PUT /api/settings/notifications/overspent': quiet,
    });
    const { user } = renderApp('/settings/notifications');
    const bills = await screen.findByRole('switch', { name: 'Notify: Bills at risk' });
    await waitFor(() => {
      expect(bills).toBeEnabled();
    });
    expect(bills).not.toBeChecked();
    expect(screen.getAllByRole('switch', { name: /^Notify: / })).toHaveLength(5);
    expect(screen.getAllByRole('switch', { name: /^Badge: / })).toHaveLength(5);
    await user.click(screen.getByRole('switch', { name: 'Badge: Overspent categories' }));
    await waitFor(() => {
      expect(api.bodies('PUT', '/api/settings/notifications/overspent')).toEqual([
        { notify: true, badge: false },
      ]);
    });
    await user.click(screen.getByRole('switch', { name: 'Notify: Overspent categories' }));
    await waitFor(() => {
      expect(api.sent('PUT', '/api/settings/notifications/overspent')).toHaveLength(2);
    });
  });

  it('shows no switches and says so when the choices can’t be read', async () => {
    mockApi({ 'GET /api/settings/notifications': { status: 500, body: { error: 'Down' } } });
    renderApp('/settings/notifications');
    expect(await screen.findByText('Couldn’t load your notification choices')).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'Badge: Auto budget' })).not.toBeInTheDocument();
  });
});
