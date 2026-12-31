import { formatDate } from '#src/lib/format.ts';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { mockApi, renderApp } from './support/harness.tsx';

const token = ({
  id,
  name,
  canChange,
  lastUsedAt = null,
}: {
  id: string;
  name: string;
  canChange: boolean;
  lastUsedAt?: string | null;
}) => ({
  id,
  name,
  canChange,
  createdAt: '2026-12-10T09:00:00.000Z',
  lastUsedAt,
});

function setup() {
  const state = { tokens: [token({ id: 't1', name: 'Old script', canChange: true, lastUsedAt: '2026-12-17T08:00:00.000Z' })] };
  const api = mockApi({
    'GET /api/accounts': [],
    'GET /api/access-tokens': () => state.tokens,
    'POST /api/access-tokens': ({ body }: { body: { name: string; canChange: boolean } }) => {
      const made = token({ id: 't2', name: body.name, canChange: body.canChange });
      state.tokens = [...state.tokens, made];
      return { status: 201, body: { ...made, token: 'budget_pat_secret' } };
    },
    'DELETE /api/access-tokens/t1': () => {
      state.tokens = state.tokens.filter((one) => one.id !== 't1');
      return { ok: true };
    },
  });
  return { api, ...renderApp('/settings/access') };
}

describe('access tokens', () => {
  it('lists tokens, and makes a read-only one, shown once', async () => {
    const { api, user } = setup();
    const list = await screen.findByRole('list', { name: 'Access tokens' });
    const old = within(list).getByRole('listitem', { name: 'Old script' });
    expect(old).toHaveTextContent('Can change data');
    expect(old).toHaveTextContent(`Made ${formatDate('2026-12-10')} · last used ${formatDate('2026-12-17')}`);
    await user.click(screen.getByRole('button', { name: 'Add token' }));
    const make = await screen.findByRole('button', { name: 'Add' });
    await user.click(make);
    expect(screen.getByText('Enter a name')).toBeInTheDocument();
    expect(api.sent('POST', '/api/access-tokens')).toHaveLength(0);
    await user.type(screen.getByLabelText('Name'), 'Statement check');
    await user.click(make);
    await waitFor(() => {
      expect(api.sent('POST', '/api/access-tokens')[0]?.body).toEqual({ name: 'Statement check', canChange: false });
    });
    expect(await screen.findByTestId('new-token')).toHaveTextContent('budget_pat_secret');
    expect(screen.getByText('Copy your new token now. It won’t be shown again.')).toBeInTheDocument();
    const made = await within(list).findByRole('listitem', { name: 'Statement check' });
    expect(made).toHaveTextContent('Read only');
    expect(made).toHaveTextContent('never used');
    await waitFor(() => {
      expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: /^close$/i }));
    expect(screen.queryByTestId('new-token')).not.toBeInTheDocument();
  });

  it('closes the panel for adding one without making it', async () => {
    const { api, user } = setup();
    await user.click(await screen.findByRole('button', { name: 'Add token' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Add token' })).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(api.sent('POST', '/api/access-tokens')).toHaveLength(0);
  });

  it('makes one that can change data, and revokes one once confirmed', async () => {
    const { api, user } = setup();
    await screen.findByRole('list', { name: 'Access tokens' });
    await user.click(screen.getByRole('button', { name: 'Add token' }));
    await user.type(await screen.findByLabelText('Name'), 'Fixer');
    await user.click(screen.getByRole('switch', { name: 'Can change data' }));
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/access-tokens')[0]?.body).toEqual({ name: 'Fixer', canChange: true });
    });
    const old = screen.getByRole('listitem', { name: 'Old script' });
    await user.click(within(old).getByRole('button', { name: /^Revoke/ }));
    await user.click(within(await screen.findByRole('tooltip')).getByRole('button', { name: 'Revoke' }));
    await waitFor(() => {
      expect(screen.queryByRole('listitem', { name: 'Old script' })).not.toBeInTheDocument();
    });
  });

  it('says when there are none, and when they can’t load', async () => {
    mockApi({ 'GET /api/accounts': [], 'GET /api/access-tokens': [] });
    const { unmount } = renderApp('/settings/access');
    expect(await screen.findByText('No tokens yet.')).toBeInTheDocument();
    unmount();
    mockApi({ 'GET /api/accounts': [], 'GET /api/access-tokens': { status: 500, body: { error: 'Couldn’t load your access tokens' } } });
    renderApp('/settings/access');
    expect(await screen.findByText('Couldn’t load your access tokens')).toBeInTheDocument();
  });
});
