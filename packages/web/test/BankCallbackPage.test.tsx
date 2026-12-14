import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockApi, renderApp } from './harness.tsx';

describe('BankCallbackPage', () => {
  it('finishes linking and reports how many accounts were added', async () => {
    const api = mockApi({ 'GET /api/accounts': [], 'POST /api/bank/links/ref-1/complete': { accountIds: ['a', 'b'] } });
    const { user } = renderApp('/bank/callback?ref=ref-1');
    expect(screen.getByText(/Importing your accounts/)).toBeInTheDocument();
    expect(await screen.findByText(/Linked 2 accounts/)).toBeInTheDocument();
    expect(api.sent('POST', '/api/bank/links/ref-1/complete')).toHaveLength(1);
    await user.click(screen.getByRole('link', { name: 'Go to accounts' }));
  });

  it('waits for approval in the banking app, then finishes', async () => {
    let calls = 0;
    const api = mockApi({
      'GET /api/accounts': [],
      'POST /api/bank/links/ref-3/complete': () =>
        ++calls === 1
          ? { status: 409, body: { error: 'Open the Monzo app and allow access.', code: 'approval_pending' } }
          : { accountIds: ['a'] },
    });
    const { user } = renderApp('/bank/callback?state=ref-3&code=xyz');
    expect(await screen.findByText('Open the Monzo app and allow access.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Go to accounts' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText(/Linked 1 account\./)).toBeInTheDocument();
    expect(api.sent('POST', '/api/bank/links/ref-3/complete').map((request) => request.body)).toEqual([
      { code: 'xyz' },
      { code: 'xyz' },
    ]);
  });

  it('uses the singular for one account', async () => {
    mockApi({ 'GET /api/accounts': [], 'POST /api/bank/links/ref-1/complete': { accountIds: ['a'] } });
    renderApp('/bank/callback?ref=ref-1');
    expect(await screen.findByText(/Linked 1 account\./)).toBeInTheDocument();
  });

  it('explains failures', async () => {
    mockApi({
      'GET /api/accounts': [],
      'POST /api/bank/links/ref-1/complete': { status: 400, body: { error: 'The bank did not finish linking (status RJ).' } },
    });
    renderApp('/bank/callback?ref=ref-1');
    expect(await screen.findByText(/status RJ/)).toBeInTheDocument();
  });

  it('sends Enable Banking\'s authorisation code back to the server', async () => {
    const api = mockApi({ 'GET /api/accounts': [], 'POST /api/bank/links/ref-2/complete': { accountIds: ['a'] } });
    renderApp('/bank/callback?state=ref-2&code=abc');
    expect(await screen.findByText(/Linked 1 account\./)).toBeInTheDocument();
    expect(api.sent('POST', '/api/bank/links/ref-2/complete')[0]?.body).toEqual({ code: 'abc' });
  });

  it('shows why the bank refused', async () => {
    const api = mockApi({ 'GET /api/accounts': [] });
    renderApp('/bank/callback?state=ref-2&error=access_denied&error_description=You%20declined');
    expect(await screen.findByText('You declined')).toBeInTheDocument();
    expect(api.sent('POST', '/api/bank/links/ref-2/complete')).toHaveLength(0);
  });

  it('describes a refusal without details', async () => {
    mockApi({ 'GET /api/accounts': [] });
    renderApp('/bank/callback?state=ref-2&error=access_denied');
    expect(await screen.findByText('The bank refused access (access_denied).')).toBeInTheDocument();
  });

  it('needs a reference from the bank', async () => {
    mockApi({ 'GET /api/accounts': [] });
    renderApp('/bank/callback');
    expect(await screen.findByText(/did not send a reference/)).toBeInTheDocument();
  });
});
