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

  it('needs a reference from the bank', async () => {
    mockApi({ 'GET /api/accounts': [] });
    renderApp('/bank/callback');
    expect(await screen.findByText(/did not send a reference/)).toBeInTheDocument();
  });
});
