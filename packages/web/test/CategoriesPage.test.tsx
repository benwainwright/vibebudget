import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockApi, renderApp } from './harness.tsx';

const groups = [
  { id: 'g1', name: 'Bills', sortOrder: 1, potId: null },
  { id: 'g2', name: 'Fun', sortOrder: 2, potId: null },
];
const cat = (id: string, groupId: string, name: string, sortOrder: number, extra = {}) => ({
  id,
  groupId,
  name,
  sortOrder,
  hidden: false,
  target: null,
  potId: null,
  ...extra,
});
const categories = [cat('rent', 'g1', 'Rent', 1, { target: 120000 }), cat('power', 'g1', 'Power', 2), cat('games', 'g2', 'Games', 1)];

function setup(extra: Record<string, unknown> = {}) {
  return mockApi({ 'GET /api/accounts': [], 'GET /api/categories': { groups, categories }, ...extra });
}

describe('CategoriesPage', () => {
  it('lists groups and categories in order with their targets', async () => {
    setup();
    const { user } = renderApp('/categories');
    const bills = await screen.findByTestId('group-Bills');
    expect(within(bills).getAllByRole('textbox', { name: /^Name of / }).map((input) => (input as HTMLInputElement).value)).toEqual([
      'Bills',
      'Rent',
      'Power',
    ]);
    expect(screen.getByLabelText('Target for Rent')).toHaveValue('1200.00');
    expect(screen.getByLabelText('Target for Power')).toHaveValue('');
    await user.type(screen.getByLabelText('Target for Rent'), 'x');
    await user.tab();
    expect(screen.getByLabelText('Target for Rent')).toHaveValue('1200.00');
    expect(screen.getByRole('button', { name: 'Move Bills up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Fun down' })).toBeDisabled();
  });

  it('adds, renames, reorders, retargets, moves, hides and deletes', async () => {
    // The server keeps the changes, so refetches show them.
    const saved = categories.map((category) => ({ ...category }));
    let savedGroups = [...groups];
    const patch = (id: string) => ({ body }: { body: Record<string, unknown> }) => Object.assign(saved.find((c) => c.id === id) as object, body);
    const api = setup({
      'GET /api/categories': () => ({ groups: savedGroups, categories: saved }),
      'PATCH /api/categories/rent': patch('rent'),
      'PATCH /api/categories/power': patch('power'),
      'PATCH /api/categories/games': patch('games'),
      'POST /api/groups': { status: 201, body: { id: 'g3', name: 'Savings', sortOrder: 3, potId: null } },
      'POST /api/categories': { status: 201, body: cat('c9', 'g1', 'Water', 3) },
      'PATCH /api/groups/g1': { ...groups[0], name: 'Bills & utilities' },
      'PUT /api/groups/order': groups,
      'PUT /api/categories/order': categories,
      'DELETE /api/categories/games': { ok: true },
      'DELETE /api/groups/g2': () => {
        savedGroups = savedGroups.filter((group) => group.id !== 'g2');
        return { ok: true };
      },
    });
    const { user } = renderApp('/categories');
    await screen.findByTestId('group-Bills');

    await user.type(screen.getByLabelText('Category group name'), 'Savings{Enter}');
    await waitFor(() => expect(api.sent('POST', '/api/groups')[0]?.body).toEqual({ name: 'Savings' }));
    // Blank names are ignored.
    await user.type(screen.getByLabelText('Category group name'), '   {Enter}');
    expect(api.sent('POST', '/api/groups')).toHaveLength(1);

    await user.type(screen.getByLabelText('Category in Bills name'), 'Water{Enter}');
    await waitFor(() => expect(api.sent('POST', '/api/categories')[0]?.body).toEqual({ groupId: 'g1', name: 'Water' }));

    const groupName = screen.getByLabelText('Name of Bills');
    await user.clear(groupName);
    await user.type(groupName, 'Bills & utilities{Enter}');
    await waitFor(() => expect(api.sent('PATCH', '/api/groups/g1')[0]?.body).toEqual({ name: 'Bills & utilities' }));

    // An empty or unchanged name is put back and not saved.
    const rentName = screen.getByLabelText('Name of Rent');
    await user.clear(rentName);
    await user.tab();
    expect(rentName).toHaveValue('Rent');
    await user.click(rentName);
    await user.tab();
    await user.clear(screen.getByLabelText('Name of Rent'));
    await user.type(screen.getByLabelText('Name of Rent'), 'Mortgage{Enter}');
    await waitFor(() => expect(api.sent('PATCH', '/api/categories/rent')[0]?.body).toEqual({ name: 'Mortgage' }));

    const target = screen.getByLabelText('Target for Power');
    await user.type(target, 'lots');
    await user.tab();
    expect(target).toHaveValue('');
    await user.type(target, '-50{Enter}');
    await waitFor(() => expect(api.sent('PATCH', '/api/categories/power')[0]?.body).toEqual({ target: 5000 }));
    const bodies = () => api.sent('PATCH', '/api/categories/power').map((request) => request.body);
    await user.type(screen.getByLabelText('Target for Power'), '{Control>}a{/Control}{Backspace}');
    await user.tab();
    await waitFor(() => expect(bodies()).toContainEqual({ target: null }));

    await user.click(screen.getByLabelText('Group of Power', { selector: 'input' }));
    await user.click(await screen.findByRole('option', { name: 'Fun' }));
    await waitFor(() => expect(bodies()).toContainEqual({ groupId: 'g2' }));

    await user.click(screen.getByLabelText('Hide Games'));
    await waitFor(() => expect(api.sent('PATCH', '/api/categories/games')).toHaveLength(1));

    await user.click(screen.getByRole('button', { name: 'Move Fun up' }));
    await waitFor(() => expect(api.sent('PUT', '/api/groups/order')[0]?.body).toEqual({ ids: ['g2', 'g1'] }));

    await user.click(screen.getByRole('button', { name: 'Delete Games' }));
    await user.click(await screen.findByRole('button', { name: 'Keep' }));
    expect(api.sent('DELETE', '/api/categories/games')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Delete Games' }));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(api.sent('DELETE', '/api/categories/games')).toHaveLength(1));

    await user.click(screen.getByRole('button', { name: 'Delete Fun' }));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(screen.queryByTestId('group-Fun')).not.toBeInTheDocument());
  }, 60_000);

  it('reorders categories within a group', async () => {
    const api = setup({ 'PUT /api/categories/order': categories });
    const { user } = renderApp('/categories');
    await user.click(await screen.findByRole('button', { name: 'Move Power up' }));
    await waitFor(() => expect(api.sent('PUT', '/api/categories/order')[0]?.body).toEqual({ ids: ['power', 'rent'] }));
    await user.click(screen.getByRole('button', { name: 'Move Rent down' }));
    await waitFor(() => expect(api.sent('PUT', '/api/categories/order')).toHaveLength(2));
  });

  it('shows the budget straight away with new groups and categories', async () => {
    const waiting: (() => void)[] = [];
    setup({
      'GET /api/budget/2026-12': { month: '2026-12', readyToAssign: 0, income: 0, assigned: 0, activity: 0, available: 0, overspentLastMonth: 0, uncategorised: 0, groups: [{ id: 'g1', name: 'Bills', assigned: 0, activity: 0, available: 0, categories: [] }] },
      'GET /api/budget/2026-11': { status: 500, body: { error: 'No' } },
      'POST /api/groups': () => new Promise((resolve) => waiting.push(() => resolve({ id: 'g3', name: 'New', sortOrder: 3, potId: null }))),
      'POST /api/categories': () => new Promise((resolve) => waiting.push(() => resolve(cat('c', 'g1', 'Water', 3)))),
    });
    const { user } = renderApp('/categories');
    await screen.findByTestId('group-Bills');
    await user.type(screen.getByLabelText('Category group name'), 'New{Enter}');
    const created = await screen.findByTestId('group-New');
    expect(within(created).getByRole('button', { name: 'Delete New' })).toBeDisabled();
    expect(within(created).queryByRole('form')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Category in Bills name'), 'Water{Enter}');
    expect(await screen.findByRole('button', { name: 'Delete Water' })).toBeDisabled();
    for (const finish of waiting) finish();
  });

  it('suggests a first group, and shows load errors', async () => {
    mockApi({ 'GET /api/accounts': [], 'GET /api/categories': { groups: [], categories: [] } });
    renderApp('/categories');
    expect(await screen.findByText(/Start by adding a category group/)).toBeInTheDocument();
  });

  it('shows load errors', async () => {
    mockApi({ 'GET /api/accounts': [], 'GET /api/categories': { status: 500, body: { error: 'Broken' } } });
    renderApp('/categories');
    expect(await screen.findByText('Broken')).toBeInTheDocument();
  });
});
