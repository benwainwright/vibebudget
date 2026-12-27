import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { browser } from '#src/lib/sent-to-monzo.ts';
import { useConnectPage } from '#src/pages/ConnectPage/useConnectPage.ts';
import { mockApi, renderApp } from './support/harness.tsx';
import { runHook } from './support/run-hook.tsx';

const asked = {
  response_type: 'code',
  client_id: 'sealed',
  redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
  code_challenge: 'c'.repeat(43),
  code_challenge_method: 'S256',
  state: 'keep-me',
};
const path = `/connect?${new URLSearchParams({ ...asked, resource: 'https://budget.test/api/mcp' }).toString()}`;
const address = 'https://claude.ai/api/mcp/auth_callback?code=sealed';
const routes = {
  'GET /api/accounts': [],
  'GET /api/oauth/request': { name: 'Claude', host: 'claude.ai' },
  'POST /api/oauth/answer': { address },
};

const watchBrowser = () => vi.spyOn(browser, 'go').mockImplementation(() => undefined);

describe('connecting an app', () => {
  it('says who is asking, and sends them the answer', async () => {
    const go = watchBrowser();
    const api = mockApi(routes);
    const { user } = renderApp(path);
    expect(await screen.findByText(/wants to use your budget/)).toHaveTextContent(
      'Claude wants to use your budget. Your answer goes to claude.ai.',
    );
    await user.click(screen.getByRole('radio', { name: 'Only look at my budget' }));
    await user.click(screen.getByRole('button', { name: 'Allow' }));
    await waitFor(() => {
      expect(go).toHaveBeenCalledWith(address);
    });
    expect(api.bodies('POST', '/api/oauth/answer')).toEqual([
      { request: asked, allow: true, canChange: false },
    ]);
    expect(screen.getByRole('button', { name: 'Allow' })).toBeDisabled();
  });

  it('turns an app down', async () => {
    const go = watchBrowser();
    const api = mockApi(routes);
    const { user } = renderApp(path);
    await user.click(await screen.findByRole('button', { name: 'Don’t allow' }));
    await waitFor(() => {
      expect(go).toHaveBeenCalled();
    });
    expect(api.bodies('POST', '/api/oauth/answer')).toEqual([
      { request: asked, allow: false, canChange: true },
    ]);
  });

  it('says when a link isn’t complete, or the app can’t be trusted', async () => {
    mockApi({
      ...routes,
      'GET /api/oauth/request': { status: 400, body: { error: 'Try again from the app.' } },
    });
    const { unmount } = renderApp('/connect');
    expect(await screen.findByText(/This link isn’t complete/)).toBeInTheDocument();
    unmount();
    renderApp(path);
    expect(await screen.findByText('Try again from the app.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Allow' })).not.toBeInTheDocument();
  });

  it('asks for a sign-in first', async () => {
    mockApi({ ...routes, 'POST /api/auth/login': { token: 'session' } });
    const { user } = renderApp(path, { signedIn: false });
    await user.type(screen.getByLabelText(/Password/), 'secret');
    await user.type(screen.getByLabelText(/Name/), 'admin');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('button', { name: 'Allow' })).toBeInTheDocument();
  });

  it('gives the address to connect Claude to', async () => {
    mockApi({ 'GET /api/accounts': [], 'GET /api/access-tokens': [] });
    renderApp('/settings/access');
    expect(await screen.findByTestId('mcp-address')).toHaveTextContent(
      `${location.origin}/api/mcp`,
    );
  });
});

describe('useConnectPage', () => {
  it('starts with changes allowed, and lets the app only look', async () => {
    const hook = runHook(useConnectPage, { path, routes });
    await waitFor(() => {
      expect(hook.current().app).toEqual({ name: 'Claude', host: 'claude.ai' });
    });
    expect(hook.current().canChange).toBe(true);
    await hook.act(({ setCanChange }) => {
      setCanChange(false);
    });
    expect(hook.current().canChange).toBe(false);
  });

  it('says when the answer can’t be sent', async () => {
    const go = watchBrowser();
    const hook = runHook(useConnectPage, {
      path,
      routes: { ...routes, 'POST /api/oauth/answer': { status: 500, body: { error: 'Offline' } } },
    });
    await hook.act(({ answer }) => {
      answer.mutate(true);
    });
    await waitFor(() => {
      expect(document.body).toHaveTextContent('Offline');
    });
    expect(go).not.toHaveBeenCalled();
  });
});
