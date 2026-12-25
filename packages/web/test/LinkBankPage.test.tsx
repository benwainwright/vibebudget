import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { browser } from '#src/lib/sent-to-monzo.ts';
import { mockApi, renderApp } from './support/harness.tsx';

describe('LinkBankPage', () => {
  it('sends you to Monzo to approve access', async () => {
    const go = vi.spyOn(browser, 'go').mockImplementation(() => undefined);
    const api = mockApi({
      'GET /api/accounts': [],
      'GET /api/bank/status': { enabled: true },
      'POST /api/bank/links': { status: 201, body: { link: 'https://auth.monzo.test/' } },
    });
    const { user } = renderApp('/accounts/link');
    await user.click(await screen.findByRole('button', { name: 'Continue to Monzo' }));
    await waitFor(() => {
      expect(go).toHaveBeenCalledWith('https://auth.monzo.test/');
    });
    expect(api.sent('POST', '/api/bank/links')[0]?.body).toEqual({ redirectOrigin: location.origin });
  });

  it('says why it couldn’t start, and lets you try again', async () => {
    const api = mockApi({
      'GET /api/accounts': [],
      'GET /api/bank/status': { enabled: true },
      'POST /api/bank/links': { status: 502, body: { error: 'Monzo is down' } },
    });
    const { user } = renderApp('/accounts/link');
    await user.click(await screen.findByRole('button', { name: 'Continue to Monzo' }));
    expect(await screen.findByText('Monzo is down')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Continue to Monzo' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/bank/links')).toHaveLength(2);
    });
  });

  it('explains when Monzo is not set up', async () => {
    mockApi({ 'GET /api/accounts': [], 'GET /api/bank/status': { enabled: false } });
    renderApp('/accounts/link');
    expect(await screen.findByText('Monzo is not set up on the server.')).toBeInTheDocument();
  });

  it('really navigates the browser', () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { href: location.href, assign });
    browser.go('https://monzo.test');
    expect(assign).toHaveBeenCalledWith('https://monzo.test');
  });
});
