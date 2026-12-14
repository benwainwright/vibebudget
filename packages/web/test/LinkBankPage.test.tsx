import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { browser } from '../src/pages/LinkBankPage.tsx';
import { mockApi, renderApp } from './harness.tsx';

const institutions = (request: { query: URLSearchParams }) =>
  request.query.get('country') === 'GB'
    ? [
        { id: 'MONZO', name: 'Monzo', logo: '', transactionTotalDays: 730 },
        { id: 'BARCLAYS', name: 'Barclays', logo: '', transactionTotalDays: 730 },
      ]
    : [{ id: 'AIB', name: 'AIB', logo: '', transactionTotalDays: 730 }];

describe('LinkBankPage', () => {
  it('searches banks and sends you to the chosen bank to approve access', async () => {
    const go = vi.spyOn(browser, 'go').mockImplementation(() => undefined);
    const api = mockApi({
      'GET /api/accounts': [],
      'GET /api/bank/institutions': institutions,
      'POST /api/bank/links': { status: 201, body: { link: 'https://bank.test/consent' } },
    });
    const { user } = renderApp('/accounts/link');
    expect(await screen.findByText('Monzo')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Search banks'), 'mon');
    expect(screen.queryByText('Barclays')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Search banks'), 'key');
    expect(screen.getByText('No banks match.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Search banks'));

    await user.click(screen.getByRole('button', { name: /Monzo/ }));
    await waitFor(() => expect(go).toHaveBeenCalledWith('https://bank.test/consent'));
    expect(api.sent('POST', '/api/bank/links')[0]?.body).toEqual({
      institutionId: 'MONZO',
      redirectOrigin: window.location.origin,
    });
  });

  it('changes country', async () => {
    mockApi({ 'GET /api/accounts': [], 'GET /api/bank/institutions': institutions });
    const { user } = renderApp('/accounts/link');
    await screen.findByText('Monzo');
    await user.click(screen.getByLabelText('Country', { selector: 'input' }));
    await user.click(await screen.findByRole('option', { name: 'Ireland' }));
    expect(await screen.findByText('AIB')).toBeInTheDocument();
  });

  it('shows errors from the bank', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/bank/institutions': institutions,
      'POST /api/bank/links': { status: 502, body: { error: 'GoCardless is down' } },
    });
    const { user } = renderApp('/accounts/link');
    await user.click(await screen.findByRole('button', { name: /Barclays/ }));
    expect(await screen.findByText('GoCardless is down')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Barclays/ })).toBeEnabled();
  });

  it('shows when banks cannot be listed', async () => {
    mockApi({ 'GET /api/accounts': [], 'GET /api/bank/institutions': { status: 400, body: { error: 'Not set up' } } });
    renderApp('/accounts/link');
    expect(await screen.findByText('Not set up')).toBeInTheDocument();
  });

  it('really navigates the browser', () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    browser.go('https://bank.test');
    expect(assign).toHaveBeenCalledWith('https://bank.test');
  });
});
