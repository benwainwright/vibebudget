import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { browser } from '../src/pages/LinkBankPage.tsx';
import { mockApi, renderApp } from './harness.tsx';

const status = { enabled: true, providers: ['enablebanking'] };

const institutions = (request: { query: URLSearchParams }) =>
  request.query.get('provider') === 'gocardless'
    ? [{ id: 'GC_BANK', name: 'GoCardless Bank', logo: '' }]
    : request.query.get('country') === 'GB'
      ? [
          { id: 'MONZO', name: 'Monzo', logo: '' },
          { id: 'BARCLAYS', name: 'Barclays', logo: 'https://example.com/barclays.png' },
        ]
      : [{ id: 'AIB', name: 'AIB', logo: '' }];

describe('LinkBankPage', () => {
  it('searches banks and sends you to the chosen bank to approve access', async () => {
    const go = vi.spyOn(browser, 'go').mockImplementation(() => undefined);
    const api = mockApi({
      'GET /api/accounts': [],
      'GET /api/bank/status': status,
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
      provider: 'enablebanking',
    });
  });

  it('changes country', async () => {
    mockApi({ 'GET /api/accounts': [], 'GET /api/bank/status': status, 'GET /api/bank/institutions': institutions });
    const { user } = renderApp('/accounts/link');
    await screen.findByText('Monzo');
    await user.click(screen.getByLabelText('Country', { selector: 'input' }));
    await user.click(await screen.findByRole('option', { name: 'Ireland' }));
    expect(await screen.findByText('AIB')).toBeInTheDocument();
  });

  it('shows errors from the bank', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/bank/status': status,
      'GET /api/bank/institutions': institutions,
      'POST /api/bank/links': { status: 502, body: { error: 'GoCardless is down' } },
    });
    const { user } = renderApp('/accounts/link');
    await user.click(await screen.findByRole('button', { name: /Barclays/ }));
    expect(await screen.findByText('GoCardless is down')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Barclays/ })).toBeEnabled();
  });

  it('shows when banks cannot be listed', async () => {
    mockApi({
      'GET /api/accounts': [],
      'GET /api/bank/status': status,
      'GET /api/bank/institutions': { status: 400, body: { error: 'Not set up' } },
    });
    renderApp('/accounts/link');
    expect(await screen.findByText('Not set up')).toBeInTheDocument();
  });

  it('lets you choose the provider when more than one is set up', async () => {
    const api = mockApi({
      'GET /api/accounts': [],
      'GET /api/bank/status': { enabled: true, providers: ['enablebanking', 'gocardless'] },
      'GET /api/bank/institutions': institutions,
    });
    const { user } = renderApp('/accounts/link');
    expect(await screen.findByText('Monzo')).toBeInTheDocument();
    expect(screen.getByText(/through Enable Banking/)).toBeInTheDocument();
    await user.click(screen.getByText('GoCardless'));
    expect(await screen.findByText('GoCardless Bank')).toBeInTheDocument();
    expect(api.requests.some((request) => request.query.get('provider') === 'gocardless')).toBe(true);
  });

  it('explains when no provider is set up', async () => {
    mockApi({ 'GET /api/accounts': [], 'GET /api/bank/status': { enabled: false, providers: [] } });
    renderApp('/accounts/link');
    expect(await screen.findByText('Bank syncing is not set up on the server.')).toBeInTheDocument();
  });

  it('really navigates the browser', () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    browser.go('https://bank.test');
    expect(assign).toHaveBeenCalledWith('https://bank.test');
  });
});
