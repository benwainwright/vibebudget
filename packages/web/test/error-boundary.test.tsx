import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ErrorBoundary, Failed } from '../src/components/ErrorBoundary.tsx';
import { account, mockApi, renderApp } from './harness.tsx';

function Broken(): never {
  throw new TypeError("Cannot read properties of undefined (reading 'length')");
}

describe('something that fails to draw', () => {
  it('shows the fallback in its place, and draws again once its key changes', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { rerender } = render(
      <>
        <ErrorBoundary fallback={<p>Couldn’t show it</p>} resetKey="/a">
          <Broken />
        </ErrorBoundary>
        <p>Everything else</p>
      </>,
    );
    expect(screen.getByText('Couldn’t show it')).toBeInTheDocument();
    expect(screen.getByText('Everything else')).toBeInTheDocument();
    expect(logged).toHaveBeenCalled();

    rerender(
      <ErrorBoundary fallback={<p>Couldn’t show it</p>} resetKey="/a">
        <p>Fixed</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText('Couldn’t show it')).toBeInTheDocument();

    rerender(
      <ErrorBoundary fallback={<p>Couldn’t show it</p>} resetKey="/b">
        <p>Fixed</p>
      </ErrorBoundary>,
    );
    expect(screen.getByText('Fixed')).toBeInTheDocument();
  });

  it('offers to reload without the data kept from before', async () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    localStorage.setItem('budget.cache', '{}');
    render(<Failed title="This card couldn’t be shown" />);
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(localStorage.getItem('budget.cache')).toBeNull();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('keeps one home page card that can’t be drawn from blanking the page', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    // The shape of the home page's data before the To categorise card listed each transaction.
    mockApi({
      'GET /api/accounts': [account()],
      'GET /api/dashboard': {
        period: { from: '2026-11-28', to: '2026-12-27', fromPay: true },
        billsAtRisk: [],
        billsDue: [],
        upcoming: [],
        uncategorised: 2,
        uncategorisedPending: 0,
        month: '2026-12',
      },
      'GET /api/categories': { groups: [], categories: [] },
      'GET /api/recurring': [],
      'GET /api/recurring/suggestions': [],
    });
    renderApp('/');
    expect(await screen.findByText('This card couldn’t be shown')).toBeInTheDocument();
    expect(screen.getByText('Nothing scheduled in the next 7 days.')).toBeInTheDocument();
  });
});
