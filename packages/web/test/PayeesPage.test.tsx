import { type PayeeSummary, requirePresent } from '@budget/core';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { closeDialog, mockApi, renderApp } from './support/harness.tsx';

describe('PayeesPage', () => {
  const payees = [
    { name: 'Tesco', count: 10, lastDate: '2026-12-10', renamedFrom: 2, tags: ['shop'] },
    { name: 'TESCO STORES 123', count: 3, lastDate: '2026-12-01', renamedFrom: 0, tags: [] },
    { name: 'Tesco Express', count: 1, lastDate: '2026-11-01', renamedFrom: 1, tags: [] },
    { name: 'Coffee', count: 1, lastDate: '2026-11-01', renamedFrom: 0, tags: ['cafe'] },
  ];

  it('shows a screenful of payees at a time, starting again for each search', async () => {
    const many = Array.from({ length: 60 }, (_item, index) => ({
      name: `Payee ${String(index).padStart(2, '0')}`,
      count: 1,
      lastDate: '2026-12-01',
      renamedFrom: 0,
      tags: [],
    }));
    mockApi({ 'GET /api/payees': many });
    const { user } = renderApp('/settings/payees');
    expect(await screen.findByTestId('payee-Payee 24')).toBeInTheDocument();
    expect(screen.queryByTestId('payee-Payee 25')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByTestId('payee-Payee 49')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByTestId('payee-Payee 59')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Search payees'), 'payee');
    expect(screen.queryByTestId('payee-Payee 25')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Load more' })).toBeInTheDocument();
  });

  it('finds payees by their tags as well as their names', async () => {
    mockApi({ 'GET /api/payees': payees });
    const { user } = renderApp('/settings/payees');
    await user.type(await screen.findByLabelText('Search payees'), 'caf');
    expect(screen.getByTestId('payee-Coffee')).toBeInTheDocument();
    expect(screen.queryByTestId('payee-Tesco')).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText('Search payees'));
    await user.type(screen.getByLabelText('Search payees'), 'SHOP');
    expect(screen.getByTestId('payee-Tesco')).toBeInTheDocument();
    expect(screen.queryByTestId('payee-Coffee')).not.toBeInTheDocument();
  });

  it('tags payees, suggesting the tags others have', async () => {
    let isRefuse = false;
    const api = mockApi({
      'GET /api/payees': payees,
      'PUT /api/payees/tags': () => (isRefuse ? { status: 400, body: { error: 'No' } } : { payee: 'Tesco', tags: [] }),
    });
    const { user } = renderApp('/settings/payees');
    const tags = await screen.findByLabelText('Tags for TESCO STORES 123', { selector: 'input' });
    await user.type(tags, 'ca');
    await user.click(await screen.findByRole('option', { name: 'cafe' }));
    await waitFor(() => {
      expect(api.sent('PUT', '/api/payees/tags')[0]?.body).toEqual({ payee: 'TESCO STORES 123', tags: ['cafe'] });
    });
    await user.type(tags, '#Bar,');
    await waitFor(() => {
      expect(api.bodies('PUT', '/api/payees/tags')[1]).toMatchObject({ tags: expect.arrayContaining(['bar']) as unknown });
    });
    isRefuse = true;
    await user.type(screen.getByLabelText('Tags for Coffee', { selector: 'input' }), 'late,');
    expect(await screen.findByText('No')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(screen.getByTestId('payee-Coffee')).queryByText('late')).not.toBeInTheDocument();
    });
  });

  it('adds the tag typed, not a longer one that contains it', async () => {
    const tagged = [
      { name: 'Coffee', count: 1, lastDate: '2026-11-01', renamedFrom: 0, tags: ['dog food'] },
      { name: 'Tesco', count: 1, lastDate: '2026-11-01', renamedFrom: 0, tags: ['food'] },
    ];
    const api = mockApi({ 'GET /api/payees': tagged, 'PUT /api/payees/tags': { payee: 'Coffee', tags: [] } });
    const { user } = renderApp('/settings/payees');
    const tags = await screen.findByLabelText('Tags for Coffee', { selector: 'input' });
    await user.type(tags, 'food');
    expect(await screen.findByRole('option', { name: 'food' })).toBeInTheDocument();
    fireEvent.keyDown(tags, { key: 'Enter', keyCode: 13 });
    await waitFor(() => {
      expect(api.bodies('PUT', '/api/payees/tags')).toEqual([{ payee: 'Coffee', tags: ['dog food', 'food'] }]);
    });
  });

  it('suggests payees to merge, merging one in a tap or leaving it be', async () => {
    const [tesco, stores, express, coffee] = payees as [PayeeSummary, PayeeSummary, PayeeSummary, PayeeSummary];
    const groups = [
      [tesco, stores, express],
      ...Array.from({ length: 6 }, (_item, index) => [
        { ...coffee, name: `Cafe ${String(index)}` },
        { ...coffee, name: `CAFE ${String(index)} LTD` },
      ]),
    ];
    const dismissed: string[] = [];
    const api = mockApi({
      'GET /api/payees': payees,
      'GET /api/payees/similar': () => groups.filter((group) => !dismissed.includes(group[0]?.name as string)),
      'POST /api/payees/not-same': ({ body }: { body: { payees?: string[]; payee?: string; others: string[] } }) => {
        if (body.payees) {
          dismissed.push(body.payees[0] as string);
        } else if (body.payee === 'Tesco Express') {
          groups[0] = groups[0]?.slice(0, 2) as PayeeSummary[];
        } else {
          dismissed.push(body.others[0] as string);
        }
        return { ok: true };
      },
      'POST /api/payees/merge': { renamed: 4, rules: [] },
    });
    const { user } = renderApp('/settings/payees');
    await user.click(await screen.findByRole('button', { name: /Check for duplicates/ }));
    const list = await screen.findByRole('list', { name: 'Payees to merge' });
    expect(screen.getByText('7 payees may have more than one name')).toBeInTheDocument();
    expect(within(list).getAllByRole('listitem')).toHaveLength(5);
    await user.click(within(list).getByRole('button', { name: 'Show all 7' }));
    expect(within(list).getAllByRole('listitem')).toHaveLength(7);

    await user.click(within(within(list).getByRole('listitem', { name: 'Cafe 0' })).getByRole('button', { name: /Not the same/ }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/payees/not-same')[0]?.body).toEqual({ payees: ['Cafe 0', 'CAFE 0 LTD'] });
    });
    expect(within(list).queryByRole('listitem', { name: 'Cafe 0' })).not.toBeInTheDocument();

    await user.click(within(list).getByLabelText('Leave CAFE 1 LTD out'));
    await waitFor(() => {
      expect(api.sent('POST', '/api/payees/not-same')[1]?.body).toEqual({ payee: 'CAFE 1 LTD', others: ['Cafe 1'] });
    });
    expect(within(list).queryByRole('listitem', { name: 'Cafe 1' })).not.toBeInTheDocument();
    await user.click(within(list).getByLabelText('Leave Tesco Express out'));
    await waitFor(() => {
      expect(api.sent('POST', '/api/payees/not-same')[2]?.body).toEqual({ payee: 'Tesco Express', others: ['Tesco', 'TESCO STORES 123'] });
    });
    expect(within(within(list).getByRole('listitem', { name: 'Tesco' })).queryByText('Tesco Express')).not.toBeInTheDocument();

    await user.click(within(within(list).getByRole('listitem', { name: 'Tesco' })).getByRole('button', { name: /Merge/ }));
    const form = await screen.findByRole('form', { name: 'Merge payees' });
    expect(within(form).getByText('Merging Tesco, TESCO STORES 123.')).toBeInTheDocument();
    await user.click(within(form).getByRole('button', { name: 'Merge' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/payees/merge')[0]?.body).toEqual({
        payees: ['Tesco', 'TESCO STORES 123'],
        name: 'Tesco',
        addRules: true,
      });
    });
  });

  it('checks for duplicates only when asked, and again each time you ask', async () => {
    let similar: unknown = [];
    const api = mockApi({ 'GET /api/payees': payees, 'GET /api/payees/similar': () => similar });
    const { user } = renderApp('/settings/payees');
    await screen.findByTestId('payee-Tesco');
    const check = screen.getByRole('button', { name: /Check for duplicates/ });
    expect(api.sent('GET', '/api/payees/similar')).toHaveLength(0);

    await user.click(check);
    expect(await screen.findByText('No duplicates found.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Payees to merge' })).not.toBeInTheDocument();
    expect(api.sent('GET', '/api/payees/similar')).toHaveLength(1);

    similar = [payees.slice(0, 2)];
    await user.click(check);
    expect(await screen.findByText('1 payee may have more than one name')).toBeInTheDocument();
    expect(screen.queryByText('No duplicates found.')).not.toBeInTheDocument();

    similar = { status: 500, body: { error: 'Check broke' } };
    await user.click(check);
    expect(await screen.findByText('Couldn’t load possible duplicates')).toBeInTheDocument();
  });

  it('searches, then merges the payees chosen', async () => {
    const api = mockApi({
      'GET /api/payees': payees,
      'POST /api/payees/merge': { renamed: 4, rules: [{ id: 'a' }, { id: 'b' }] },
    });
    const { user } = renderApp('/settings/payees');
    expect(within(await screen.findByTestId('payee-Tesco')).getByText('2 rules rename to this')).toBeInTheDocument();
    expect(within(screen.getByTestId('payee-Tesco Express')).getByText('A rule renames to this')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Merge' })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Search payees'), 'tesco');
    expect(screen.queryByTestId('payee-Coffee')).not.toBeInTheDocument();
    await user.click(screen.getByLabelText('Choose TESCO STORES 123'));
    expect(screen.getByRole('toolbar', { name: 'Chosen payees' })).toHaveTextContent('1 chosen');
    expect(screen.queryByRole('button', { name: 'Merge' })).not.toBeInTheDocument();
    await user.click(within(screen.getByRole('toolbar', { name: 'Chosen payees' })).getByRole('button', { name: 'Clear selection' }));
    expect(screen.queryByRole('toolbar', { name: 'Chosen payees' })).not.toBeInTheDocument();
    await user.click(screen.getByLabelText('Choose TESCO STORES 123'));
    await user.click(within(screen.getByTestId('payee-Tesco')).getByText('10'));
    await user.click(screen.getByLabelText('Choose Tesco Express'));
    await user.click(screen.getByLabelText('Choose Tesco Express'));
    await user.click(screen.getByRole('button', { name: 'Merge' }));
    const form = await screen.findByRole('form', { name: 'Merge payees' });
    expect(within(form).getByLabelText(/Name to keep/, { selector: 'input' })).toHaveValue('Tesco');
    await user.click(within(form).getByRole('button', { name: 'Merge' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/payees/merge')[0]?.body).toEqual({
        payees: ['Tesco', 'TESCO STORES 123'],
        name: 'Tesco',
        addRules: true,
      });
    });
    expect(await screen.findByText('Renamed 4 transactions to Tesco and added a rule')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('form', { name: 'Merge payees' })).not.toBeInTheDocument();
    });
    expect(screen.getByLabelText('Choose Tesco')).not.toBeChecked();

    await user.clear(screen.getByLabelText('Search payees'));
    await user.type(screen.getByLabelText('Search payees'), 'nothing');
    expect(screen.getByText('No payees match “nothing”.')).toBeInTheDocument();
  });

  it('renames a single payee, with a rule for future transactions', async () => {
    const api = mockApi({ 'GET /api/payees': payees, 'POST /api/payees/merge': { renamed: 3, rules: [{ id: 'a' }] } });
    const { user } = renderApp('/settings/payees');
    await user.click(await screen.findByLabelText('Choose TESCO STORES 123'));
    await user.click(within(screen.getByRole('toolbar', { name: 'Chosen payees' })).getByRole('button', { name: 'Rename' }));
    expect(await screen.findByRole('heading', { name: 'Rename payee' })).toBeInTheDocument();
    const form = await screen.findByRole('form', { name: 'Rename payee' });
    const name = within(form).getByLabelText('New name for TESCO STORES 123');
    expect(name).toHaveValue('TESCO STORES 123');
    expect(within(form).getByLabelText('Add a rule so future transactions with this payee get this name')).toBeChecked();
    await user.type(name, ' ');
    await user.click(within(form).getByRole('button', { name: 'Rename' }));
    expect(within(form).getByText('Enter a different name')).toBeInTheDocument();
    expect(api.sent('POST', '/api/payees/merge')).toHaveLength(0);
    await user.clear(name);
    await user.type(name, 'Corner Shop');
    await user.click(within(form).getByRole('button', { name: 'Rename' }));
    await waitFor(() => {
      expect(api.bodies('POST', '/api/payees/merge')).toEqual([{ payees: ['TESCO STORES 123'], name: 'Corner Shop', addRules: true }]);
    });
    expect(await screen.findByText('Renamed 3 transactions to Corner Shop and added a rule')).toBeInTheDocument();
    expect(screen.queryByRole('toolbar', { name: 'Chosen payees' })).not.toBeInTheDocument();
  });

  it('opens a payee’s transactions in every account from its name, without choosing it', async () => {
    const spaced = { name: 'Morrisons "Daily" ', count: 1, lastDate: '2026-12-01', renamedFrom: 0, tags: [] };
    const api = mockApi({ 'GET /api/payees': [...payees, spaced] });
    const { user } = renderApp('/settings/payees');
    const row = await screen.findByTestId('payee-TESCO STORES 123');
    const quoted = within(screen.getByTestId(`payee-${spaced.name.trim()}`)).getByRole('link');
    const query = String.raw`payee = "Morrisons \"Daily\" "`;
    expect(quoted).toHaveAttribute('href', `/transactions?q=${encodeURIComponent(query)}`);
    await user.click(within(row).getByRole('link', { name: 'TESCO STORES 123' }));
    expect(await screen.findByRole('heading', { name: 'All transactions' })).toBeInTheDocument();
    expect(screen.getByLabelText('Search transactions', { selector: 'input, textarea' })).toHaveValue('payee = "TESCO STORES 123"');
    expect(screen.queryByRole('toolbar', { name: 'Chosen payees' })).not.toBeInTheDocument();
    expect(api.sent('GET', '/api/transactions').length).toBeGreaterThan(0);
  });

  it('chooses every payee between two with Shift', async () => {
    mockApi({ 'GET /api/payees': payees });
    const { user } = renderApp('/settings/payees');
    await screen.findByTestId('payee-Tesco');
    const boxes = screen.getAllByRole('checkbox');
    await user.click(requirePresent(boxes[1]));
    await user.keyboard('{Shift>}');
    await user.click(requirePresent(boxes[3]));
    await user.keyboard('{/Shift}');
    expect(boxes[2]).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Merge' }));
    const form = await screen.findByRole('form');
    await user.click(within(form).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('form')).not.toBeInTheDocument();
    });
    expect(boxes[2]).toBeChecked();
  });

  it('merges without rules, to a new name, and reports errors', async () => {
    let reply: unknown = { renamed: 1, rules: [{ id: 'a' }] };
    const api = mockApi({ 'GET /api/payees': payees, 'POST /api/payees/merge': () => reply });
    const { user } = renderApp('/settings/payees');
    await user.click(await screen.findByLabelText('Choose Coffee'));
    await user.click(screen.getByLabelText('Choose Tesco Express'));
    await user.click(screen.getByRole('button', { name: 'Merge' }));
    let form = await screen.findByRole('form', { name: 'Merge payees' });
    const name = within(form).getByLabelText(/Name to keep/, { selector: 'input' });
    expect(name).toHaveValue('Tesco Express');
    await user.clear(name);
    await user.click(within(form).getByRole('button', { name: 'Merge' }));
    expect(within(form).getByText('Enter a name')).toBeInTheDocument();
    await user.type(name, 'Costa');
    await user.click(within(form).getByLabelText(/Add a rule/));
    await user.click(within(form).getByRole('button', { name: 'Merge' }));
    await waitFor(() => {
      expect(api.sent('POST', '/api/payees/merge')[0]?.body).toEqual({
        payees: ['Tesco Express', 'Coffee'],
        name: 'Costa',
        addRules: false,
      });
    });
    expect(await screen.findByText('Renamed 1 transaction to Costa and added a rule')).toBeInTheDocument();

    reply = { status: 400, body: { error: 'Nope' } };
    await user.click(screen.getByLabelText('Choose Coffee'));
    await user.click(screen.getByLabelText('Choose Tesco'));
    await user.click(screen.getByRole('button', { name: 'Merge' }));
    form = await screen.findByRole('form', { name: 'Merge payees' });
    await user.click(within(form).getByRole('button', { name: 'Merge' }));
    expect(await screen.findByText('Nope')).toBeInTheDocument();
    expect(await screen.findByTestId('payee-Coffee')).toBeInTheDocument();
    reply = { renamed: 2, rules: [] };
    await user.click(screen.getByLabelText('Choose Coffee'));
    await user.click(screen.getByLabelText('Choose Tesco'));
    await user.click(screen.getByRole('button', { name: 'Merge' }));
    form = await screen.findByRole('form', { name: 'Merge payees' });
    await user.click(within(form).getByRole('button', { name: 'Merge' }));
    expect(await screen.findByText('Renamed 2 transactions to Tesco')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Choose Coffee'));
    await user.click(screen.getByLabelText('Choose Tesco'));
    await user.click(screen.getByRole('button', { name: 'Merge' }));
    await screen.findByRole('form', { name: 'Merge payees' });
    await closeDialog(user);
    await waitFor(() => {
      expect(screen.queryByRole('form', { name: 'Merge payees' })).not.toBeInTheDocument();
    });
    expect(screen.getByLabelText('Choose Coffee')).toBeChecked();
  }, 20_000);

  it('says when there are no payees, and shows errors', async () => {
    mockApi({ 'GET /api/payees': [] });
    const { unmount } = renderApp('/settings/payees');
    expect(await screen.findByText('Everyone you pay or are paid by shows here once you have transactions.')).toBeInTheDocument();
    unmount();
    mockApi({ 'GET /api/payees': { status: 500, body: { error: 'Payees broke' } } });
    renderApp('/settings/payees');
    expect(await screen.findByText('Couldn’t load your payees', {}, { timeout: 5000 })).toBeInTheDocument();
  });
});
