import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockApi, renderApp } from './support/harness.tsx';

describe('BankCallbackPage', () => {
  it('finishes linking and reports how many accounts were added', async () => {
    const api = mockApi({
      'GET /api/accounts': [],
      'POST /api/bank/links/ref-1/complete': { accountIds: ['a', 'b'] },
    });
    const { user } = renderApp('/bank/callback?state=ref-1&code=abc');
    expect(screen.getByText(/Importing your accounts/)).toBeInTheDocument();
    expect(await screen.findByText(/Linked 2 accounts/)).toBeInTheDocument();
    expect(api.bodies('POST', '/api/bank/links/ref-1/complete')).toEqual([{ code: 'abc' }]);
    await user.click(screen.getByRole('link', { name: 'Go to accounts' }));
  });

  it('waits for approval in the Monzo app, then finishes', async () => {
    let calls = 0;
    const api = mockApi({
      'GET /api/accounts': [],
      'POST /api/bank/links/ref-3/complete': () =>
        ++calls === 1
          ? {
              status: 409,
              body: { error: 'Open the Monzo app and allow access.', code: 'approval_pending' },
            }
          : { accountIds: ['a'] },
    });
    const { user } = renderApp('/bank/callback?state=ref-3&code=xyz');
    expect(await screen.findByText('Open the Monzo app and allow access.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Go to accounts' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText(/Linked 1 account\./)).toBeInTheDocument();
    expect(api.bodies('POST', '/api/bank/links/ref-3/complete')).toEqual([
      { code: 'xyz' },
      { code: 'xyz' },
    ]);
  });

  it('uses the singular for one account', async () => {
    mockApi({
      'GET /api/accounts': [],
      'POST /api/bank/links/ref-1/complete': { accountIds: ['a'] },
    });
    renderApp('/bank/callback?state=ref-1&code=abc');
    expect(await screen.findByText(/Linked 1 account\./)).toBeInTheDocument();
  });

  it('explains failures', async () => {
    mockApi({
      'GET /api/accounts': [],
      'POST /api/bank/links/ref-1/complete': {
        status: 400,
        body: { error: 'Monzo did not send an authorisation code back.' },
      },
    });
    renderApp('/bank/callback?state=ref-1&code=abc');
    expect(await screen.findByText(/did not send an authorisation code/)).toBeInTheDocument();
  });

  it('shows why Monzo refused', async () => {
    const api = mockApi({ 'GET /api/accounts': [] });
    renderApp('/bank/callback?state=ref-2&error=access_denied&error_description=You%20declined');
    expect(await screen.findByText('You declined')).toBeInTheDocument();
    expect(api.sent('POST', '/api/bank/links/ref-2/complete')).toHaveLength(0);
  });

  it('describes a refusal without details', async () => {
    mockApi({ 'GET /api/accounts': [] });
    renderApp('/bank/callback?state=ref-2&error=access_denied');
    expect(await screen.findByText('Monzo refused access (access_denied).')).toBeInTheDocument();
  });

  it('needs a reference from Monzo', async () => {
    mockApi({ 'GET /api/accounts': [] });
    renderApp('/bank/callback');
    expect(await screen.findByText(/did not send a reference/)).toBeInTheDocument();
  });
});
