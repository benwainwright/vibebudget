import { screen, waitFor, within } from '@testing-library/react';
import { gunzipSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { download, packFile } from '#src/pages/DataPage/export-file.ts';
import { mockApi, renderApp } from './support/harness.tsx';

const file = {
  format: 'budget-export',
  version: 1,
  exportedAt: '2026-12-16T08:00:00.000Z',
  tables: { transactions: [{}, {}] },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('import and export', () => {
  it('exports everything to a file', async () => {
    const save = vi.spyOn(download, 'save').mockImplementation(() => undefined);
    mockApi({ 'GET /api/accounts': [], 'GET /api/export': file });
    const { user } = renderApp('/settings/data');
    await user.click(await screen.findByRole('button', { name: 'Export everything' }));
    await waitFor(() => {
      expect(save).toHaveBeenCalledWith(JSON.stringify(file), 'budget-2026-12-16.json');
    });
    expect(await screen.findByText('Exported 2 transactions')).toBeInTheDocument();
    save.mockRestore();
  });

  it('saves a file in the browser', () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const revoke = vi.fn();
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: revoke }),
    );
    download.save('{}', 'budget.json');
    expect(click).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith('blob:x');
    click.mockRestore();
  });

  it('gzips the file where the browser can', async () => {
    const plain = new Blob(['{"a":1}']);
    const packed = await packFile(plain);
    expect(packed.type).toBe('application/gzip');
    const unpacked = gunzipSync(await packed.body.arrayBuffer());
    expect(unpacked.toString()).toBe('{"a":1}');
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
    await user.click(importButton);
    expect(screen.getByText('Choose a file')).toBeInTheDocument();
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    await user.upload(
      input,
      new File([JSON.stringify(file)], 'budget-2026-12-16.json', { type: 'application/json' }),
    );
    await user.click(importButton);
    let dialog = await screen.findByRole('dialog', { name: 'Replace everything here?' });
    expect(dialog).toHaveTextContent('replaced by budget-2026-12-16.json');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    await user.click(importButton);
    await screen.findByRole('dialog', { name: 'Replace everything here?' });
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(api.sent('POST', '/api/import')).toHaveLength(0);

    await user.click(importButton);
    dialog = await screen.findByRole('dialog', { name: 'Replace everything here?' });
    await user.click(within(dialog).getByRole('button', { name: 'Replace everything' }));
    expect(await screen.findByText('Imported 120 transactions in 3 accounts')).toBeInTheDocument();
    expect(api.sent('POST', '/api/import')[0]?.headers.get('content-type')).toBe(
      'application/json',
    );
    await user.click(importButton);
    expect(await screen.findByText('Choose a file')).toBeInTheDocument();
    expect(document.querySelector<HTMLInputElement>('input[type="file"]')?.files).toHaveLength(0);
  });

  it('says why an import failed', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    mockApi({
      'GET /api/accounts': [],
      'POST /api/import': { status: 400, body: { error: 'This isn’t a Budget export file' } },
      'GET /api/export': { status: 500, body: { error: 'Down' } },
    });
    const { user } = renderApp('/settings/data');
    await user.upload(
      document.querySelector('input[type="file"]') as HTMLInputElement,
      new File(['{}'], 'other.json'),
    );
    await user.click(await screen.findByRole('button', { name: 'Import' }));
    await user.click(await screen.findByRole('button', { name: 'Replace everything' }));
    expect(await screen.findByText('This isn’t a Budget export file')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Export everything' }));
    expect(await screen.findByText('Down')).toBeInTheDocument();
  });
});
