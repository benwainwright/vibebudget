import { formatDate } from '#src/lib/format.ts';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'bun:test';
import { tokenStore } from '#src/api/token-store.ts';
import { mockApi, renderApp, type ApiRequest, openMore } from './support/harness.tsx';

const user = ({ id, name, isAdmin = false }: { id: string; name: string; isAdmin?: boolean }) => ({
  id,
  name,
  isAdmin,
  createdAt: '2026-12-25T09:00:00.000Z',
});
const ben = { ...user({ id: 'owner', name: 'Ben', isAdmin: true }), ownMonzoClient: null };
const sam = { ...user({ id: 'u1', name: 'Sam' }), ownMonzoClient: false };

afterEach(() => vi.restoreAllMocks());

function setup() {
  const state = { users: [user({ id: 'owner', name: 'Ben', isAdmin: true }), user({ id: 'u1', name: 'Sam' })] };
  const api = mockApi({
    'GET /api/accounts': [],
    'GET /api/me': ben,
    'GET /api/users': () => state.users,
    'POST /api/users': ({ body }: ApiRequest<{ name: string }>) => {
      if (body.name === 'Sam') {
        return { status: 400, body: { error: 'Someone is already called Sam' } };
      }
      const added = user({ id: 'u2', name: body.name });
      state.users = [...state.users, added];
      return { status: 201, body: added };
    },
    'POST /api/users/u1/password': ({ body }: ApiRequest<{ password: string }>) =>
      body.password === 'not allowed' ? { status: 400, body: { error: 'Not that one' } } : { ok: true },
    'DELETE /api/users/u1': () => {
      state.users = state.users.filter((one) => one.id !== 'u1');
      return { ok: true };
    },
  });
  return { api, state };
}

describe('users', () => {
  it('are listed in settings for the admin, who can add one', async () => {
    const { api } = setup();
    const { user } = renderApp('/settings');
    await user.click(await screen.findByRole('link', { name: /^Users/ }));
    const list = await screen.findByRole('list', { name: 'Users' });
    const me = within(list).getByRole('listitem', { name: 'Ben' });
    expect(me).toHaveTextContent('Admin');
    expect(within(me).queryByRole('button')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add user' }));
    const panel = await screen.findByRole('dialog', { name: 'Add user' });
    await user.click(within(panel).getByRole('button', { name: 'Add' }));
    expect(api.sent('POST', '/api/users')).toHaveLength(0);
    await user.type(within(panel).getByLabelText(/^Name/), 'Sam');
    await user.type(within(panel).getByLabelText(/^Password/), 'long password');
    await user.click(within(panel).getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('Someone is already called Sam')).toBeInTheDocument();
    await user.clear(within(panel).getByLabelText(/^Name/));
    await user.type(within(panel).getByLabelText(/^Name/), 'Kim');
    await user.click(within(panel).getByRole('button', { name: 'Add' }));
    expect(await within(list).findByRole('listitem', { name: 'Kim' })).toHaveTextContent(`Added ${formatDate('2026-12-25')}`);
    expect(api.sent('POST', '/api/users')[1]?.body).toEqual({ name: 'Kim', password: 'long password' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Add user' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('can be given a new password', async () => {
    const { api } = setup();
    const { user } = renderApp('/settings/users');
    await openMore({ user, name: 'Sam' });
    await user.click(await screen.findByRole('menuitem', { name: 'Reset password' }));
    const panel = await screen.findByRole('dialog', { name: 'Reset password for Sam' });
    await user.click(within(panel).getByRole('button', { name: 'Save' }));
    expect(api.sent('POST', '/api/users/u1/password')).toHaveLength(0);
    await user.type(within(panel).getByLabelText(/^New password/), 'not allowed');
    await user.click(within(panel).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Not that one')).toBeInTheDocument();
    await user.clear(within(panel).getByLabelText(/^New password/));
    await user.type(within(panel).getByLabelText(/^New password/), 'long password');
    await user.click(within(panel).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Sam has a new password')).toBeInTheDocument();
    expect(api.sent('POST', '/api/users/u1/password')[1]?.body).toEqual({ password: 'long password' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('are removed only once you’re sure', async () => {
    const { api } = setup();
    const { user } = renderApp('/settings/users');
    await openMore({ user, name: 'Sam' });
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Delete Sam?' })).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(api.sent('DELETE', '/api/users/u1')).toHaveLength(0);
    await openMore({ user, name: 'Sam' });
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(screen.queryByRole('listitem', { name: 'Sam' })).not.toBeInTheDocument();
    });
  });

  it('are nobody else’s business', async () => {
    mockApi({ 'GET /api/me': sam, 'GET /api/users': { status: 403, body: { error: 'Only the admin can do this' } } });
    renderApp('/settings/users');
    expect(await screen.findByText('Only the admin can do this')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Your account' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();
  });
});

describe('your account', () => {
  it('changes your name', async () => {
    const state = { me: ben };
    mockApi({
      'GET /api/me': () => state.me,
      'PATCH /api/me': ({ body }: ApiRequest<{ name: string }>) => {
        if (body.name === 'Sam') {
          return { status: 400, body: { error: 'Someone is already called Sam' } };
        }
        state.me = { ...ben, name: body.name.trim() };
        return state.me;
      },
    });
    const { user } = renderApp('/settings/account');
    const name = await screen.findByLabelText(/^Name/);
    const save = within(name.closest('form')!).getByRole('button', { name: 'Save' });
    await user.clear(name);
    await user.click(save);
    expect(screen.getByText('Enter a name')).toBeInTheDocument();
    await user.type(name, 'Sam');
    await user.click(save);
    expect(await screen.findByText('Someone is already called Sam')).toBeInTheDocument();
    await user.clear(name);
    await user.type(name, 'Benjamin ');
    await user.click(save);
    expect(await screen.findByText('You sign in as Benjamin now')).toBeInTheDocument();
    expect(name).toHaveValue('Benjamin');
    expect(screen.queryByLabelText(/^Client ID/)).not.toBeInTheDocument();
  });

  it('changes your password, and stays signed in here', async () => {
    const api = mockApi({
      'GET /api/me': ben,
      'POST /api/me/password': ({ body }: ApiRequest<{ current: string }>) =>
        body.current === 'old' ? { token: 'newer' } : { status: 400, body: { error: 'Your current password isn’t right' } },
    });
    const { user } = renderApp('/settings/account');
    const current = await screen.findByLabelText(/^Current password/);
    expect(within(current.closest('form')!).getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(api.sent('POST', '/api/me/password')).toHaveLength(0);
    await user.type(current, 'wrong');
    await user.type(screen.getByLabelText(/^New password/), 'short');
    await user.click(within(current.closest('form')!).getByRole('button', { name: 'Save' }));
    expect(api.sent('POST', '/api/me/password')).toHaveLength(0);
    expect(screen.getByLabelText(/^New password/)).toBeInvalid();
    await user.clear(screen.getByLabelText(/^New password/));
    await user.type(screen.getByLabelText(/^New password/), 'long password');
    await user.click(within(current.closest('form')!).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Your current password isn’t right')).toBeInTheDocument();
    await user.clear(current);
    await user.type(current, 'old');
    await user.click(within(current.closest('form')!).getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/^Password changed/)).toBeInTheDocument();
    expect(tokenStore.get()).toBe('newer');
    expect(current).toHaveValue('');
  });

  it('says when it can’t load, and lets others change their Monzo client', async () => {
    mockApi({ 'GET /api/me': { status: 500, body: { error: 'Broken' } } });
    const { unmount } = renderApp('/settings/account');
    expect(await screen.findByText('Couldn’t load your sign-in details')).toBeInTheDocument();
    unmount();
    for (const [ownMonzoClient, title] of [
      [true, 'Change your Monzo client'],
      [false, 'Set up Monzo'],
    ] as const) {
      mockApi({ 'GET /api/me': { ...sam, ownMonzoClient } });
      const { unmount } = renderApp('/settings/account');
      expect(await screen.findByText(title)).toBeInTheDocument();
      unmount();
    }
  });
});

describe('linking Monzo with a client of your own', () => {
  it('asks for it first, then offers Monzo', async () => {
    const state = { set: false };
    const api = mockApi({
      'GET /api/accounts': [],
      'GET /api/me': () => ({ ...sam, ownMonzoClient: state.set }),
      'GET /api/bank/status': () => ({ enabled: state.set }),
      'PUT /api/me/monzo-client': ({ body }: ApiRequest<{ clientSecret: string }>) => {
        if (body.clientSecret === 'wrong') {
          return { status: 400, body: { error: 'Not a secret' } };
        }
        state.set = true;
        return { ...sam, ownMonzoClient: true };
      },
    });
    const { user } = renderApp('/accounts');
    await waitFor(() => {
      expect(screen.getByRole('link', { name: 'Link Monzo' })).toBeEnabled();
    });
    expect(screen.queryByText(/Syncing with Monzo is off/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Link Monzo' }));
    expect(await screen.findByText('Set up Monzo')).toBeInTheDocument();
    expect(screen.getByText(`${location.origin}/bank/callback`)).toBeInTheDocument();
    expect(screen.queryByText(/not set up on the server/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.sent('PUT', '/api/me/monzo-client')).toHaveLength(0);
    await user.type(screen.getByLabelText(/^Client ID/), 'oauth2client_1');
    await user.type(screen.getByLabelText(/^Client secret/), ' ');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.sent('PUT', '/api/me/monzo-client')).toHaveLength(0);
    expect(screen.getByLabelText(/^Client secret/)).toBeInvalid();
    await user.clear(screen.getByLabelText(/^Client secret/));
    await user.type(screen.getByLabelText(/^Client secret/), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Not a secret')).toBeInTheDocument();
    await user.clear(screen.getByLabelText(/^Client secret/));
    await user.type(screen.getByLabelText(/^Client secret/), 'right');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('button', { name: 'Continue to Monzo' })).toBeInTheDocument();
    expect(screen.queryByText('Set up Monzo')).not.toBeInTheDocument();
    expect(api.sent('PUT', '/api/me/monzo-client')[1]?.body).toEqual({ clientId: 'oauth2client_1', clientSecret: 'right' });
  });
});
