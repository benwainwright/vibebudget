import { screen, waitFor, within } from '@testing-library/react';
import { gunzipSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { download, packFile } from '../src/pages/DataPage.tsx';
import { account, choose, closeDialog, mockApi, renderApp } from './harness.tsx';

const file = { format: 'budget-export', version: 1, exportedAt: '2026-12-16T08:00:00.000Z', tables: { transactions: [{}, {}] } };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('import and export', () => {
  it('exports everything to a file', async () => {
    const save = vi.spyOn(download, 'save').mockImplementation(() => undefined);
    mockApi({ 'GET /api/accounts': [], 'GET /api/export': file });
    const { user } = renderApp('/settings/data');
    await user.click(await screen.findByRole('button', { name: 'Export everything' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith(JSON.stringify(file), 'budget-2026-12-16.json'));
    expect(await screen.findByText('Exported 2 transactions')).toBeInTheDocument();
    save.mockRestore();
  });

  it('saves a file in the browser', () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: vi.fn() }));
    download.save('{}', 'budget.json');
    expect(click).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
    click.mockRestore();
  });

  it('gzips the file where the browser can', async () => {
    const plain = new Blob(['{"a":1}']);
    const packed = await packFile(plain);
    expect(packed.type).toBe('application/gzip');
    expect(gunzipSync(Buffer.from(await packed.body.arrayBuffer())).toString()).toBe('{"a":1}');
    vi.stubGlobal('CompressionStream', undefined);
    expect(await packFile(plain)).toEqual({ body: plain, type: 'application/json' });
  });

  it('replaces everything with an export, once confirmed', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    const api = mockApi({
      'GET /api/accounts': [],
      'POST /api/import': { accounts: 3, transactions: 120 },
    });
    const { user } = renderApp('/settings/data');
    const importButton = await screen.findByRole('button', { name: 'Import' });
    expect(importButton).toBeDisabled();
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(input, new File([JSON.stringify(file)], 'budget-2026-12-16.json', { type: 'application/json' }));
    await user.click(importButton);
    let dialog = await screen.findByRole('dialog', { name: 'Replace everything here?' });
    expect(dialog).toHaveTextContent('replaced by budget-2026-12-16.json');
    await user.click(within(dialog).getByRole('button', { name: 'Keep what’s here' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(importButton);
    await screen.findByRole('dialog', { name: 'Replace everything here?' });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.sent('POST', '/api/import')).toHaveLength(0);

    await user.click(importButton);
    dialog = await screen.findByRole('dialog', { name: 'Replace everything here?' });
    await user.click(within(dialog).getByRole('button', { name: 'Replace everything' }));
    expect(await screen.findByText('Imported 120 transactions in 3 accounts')).toBeInTheDocument();
    expect(api.sent('POST', '/api/import')[0]?.headers.get('content-type')).toBe('application/json');
    await waitFor(() => expect(importButton).toBeDisabled());
  });

  it('says why an import failed', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    mockApi({
      'GET /api/accounts': [],
      'POST /api/import': { status: 400, body: { error: 'This isn’t a Budget export file' } },
      'GET /api/export': { status: 500, body: { error: 'Down' } },
    });
    const { user } = renderApp('/settings/data');
    await user.upload(document.querySelector('input[type="file"]') as HTMLInputElement, new File(['{}'], 'other.json'));
    await user.click(await screen.findByRole('button', { name: 'Import' }));
    await user.click(await screen.findByRole('button', { name: 'Replace everything' }));
    expect(await screen.findByText('This isn’t a Budget export file')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Export everything' }));
    expect(await screen.findByText('Down')).toBeInTheDocument();
  });
});

describe('combining a new bank link with an older account', () => {
  const bank = {
    provider: 'enablebanking',
    status: 'linked',
    institutionId: 'MOCK',
    institutionName: 'Mock Bank',
    lastSyncedAt: '2026-12-16T08:00:00.000Z',
    accessExpiresAt: null,
  };
  const imported = (id: string, name: string) => account({ id, name, lastSyncedAt: '2026-12-01T08:00:00.000Z' });

  it('moves the link to the account picked, and says what came in', async () => {
    const api = mockApi({
      'GET /api/accounts': [
        account({ id: 'new', name: 'New link', bank }),
        imported('old-1', 'Imported current'),
        imported('old-2', 'Imported savings'),
      ],
      'GET /api/bank/status': { enabled: true, providers: ['enablebanking'] },
      'POST /api/accounts/new/move-link': { account: imported('old-2', 'Imported savings'), imported: 1 },
    });
    const { user } = renderApp('/accounts');
    expect(await screen.findAllByText('Not linked · synced to 1 Dec 2026')).toHaveLength(2);
    // Only a linked account offers it.
    await user.click(screen.getByRole('button', { name: 'More for Imported current' }));
    expect(screen.queryByRole('menuitem', { name: 'Combine with an older copy' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: 'More for New link' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Combine with an older copy' }));
    const dialog = await screen.findByRole('dialog', { name: 'Combine New link' });
    expect(within(dialog).getByRole('button', { name: 'Combine' })).toBeDisabled();
    await choose(user, dialog, 'Account to keep', 'Imported savings');
    await user.click(within(dialog).getByRole('button', { name: 'Combine' }));
    expect(await screen.findByText('Imported savings is linked to Mock Bank, with 1 new transaction')).toBeInTheDocument();
    expect(api.sent('POST', '/api/accounts/new/move-link')[0]?.body).toEqual({ toAccountId: 'old-2' });
  }, 20_000);

  it('picks the only older account, and reports errors', async () => {
    const replies: unknown[] = [
      { status: 400, body: { error: 'Nope' } },
      { account: imported('old-1', 'Imported current'), imported: 0 },
      { account: imported('old-1', 'Imported current'), imported: 3 },
    ];
    mockApi({
      'GET /api/accounts': [account({ id: 'new', name: 'New link', bank }), imported('old-1', 'Imported current')],
      'GET /api/bank/status': { enabled: true, providers: ['enablebanking'] },
      'POST /api/accounts/new/move-link': () => replies.shift(),
    });
    const { user } = renderApp('/accounts');
    const open = async () => {
      await user.click(await screen.findByRole('button', { name: 'More for New link' }));
      await user.click(await screen.findByRole('menuitem', { name: 'Combine with an older copy' }));
      return screen.findByRole('dialog', { name: 'Combine New link' });
    };
    let dialog = await open();
    await user.click(within(dialog).getByRole('button', { name: 'Combine' }));
    expect(await screen.findByText('Nope')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    dialog = await open();
    await user.click(within(dialog).getByRole('button', { name: 'Combine' }));
    expect(await screen.findByText('Imported current is linked to Mock Bank')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await open();
    await closeDialog(user);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    dialog = await open();
    await user.click(within(dialog).getByRole('button', { name: 'Combine' }));
    expect(await screen.findByText('Imported current is linked to Mock Bank, with 3 new transactions')).toBeInTheDocument();
  }, 20_000);
});
