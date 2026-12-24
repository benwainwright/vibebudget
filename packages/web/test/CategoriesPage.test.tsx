import { act, screen, waitFor, within } from '@testing-library/react';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { mockApi, renderApp, moveItem } from './harness.tsx';

// The props of the category groups' DndContext, to send it the events a drag would.
const lanes = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }));
vi.mock('@dnd-kit/core', async (original) => {
  const real = await original<typeof import('@dnd-kit/core')>();
  return {
    ...real,
    DndContext: (props: Parameters<typeof real.DndContext>[0]) => {
      if (props.onDragOver) lanes.current = props as never;
      return createElement(real.DndContext, props);
    },
  };
});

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
  potId: null,
  ...extra,
});
const categories = [cat('rent', 'g1', 'Rent', 1), cat('power', 'g1', 'Power', 2), cat('games', 'g2', 'Games', 1)];

function setup(extra: Record<string, unknown> = {}) {
  return mockApi({ 'GET /api/accounts': [], 'GET /api/categories': { groups, categories }, ...extra });
}

describe('CategoriesPage', () => {
  it('lists groups and categories in order', async () => {
    setup();
    renderApp('/settings/categories');
    const bills = await screen.findByTestId('group-Bills');
    expect(
      within(bills)
        .getAllByRole('textbox', { name: /^Name of / })
        .map((input) => (input as HTMLInputElement).value),
    ).toEqual(['Bills', 'Rent', 'Power']);
    expect(screen.queryByLabelText('Target for Rent')).not.toBeInTheDocument();
  });

  it('adds, renames, reorders, moves, hides and deletes', async () => {
    // The server keeps the changes, so refetches show them.
    const saved = categories.map((category) => ({ ...category }));
    let savedGroups = [...groups];
    const patch =
      (id: string) =>
      ({ body }: { body: Record<string, unknown> }) =>
        Object.assign(saved.find((c) => c.id === id) as object, body);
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
    const { user } = renderApp('/settings/categories');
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

    // Past the bottom of its group, a category steps into the next one.
    await moveItem(user, 'Power', 'down');
    await waitFor(() =>
      expect(api.sent('PATCH', '/api/categories/power').map((request) => request.body)).toContainEqual({ groupId: 'g2' }),
    );
    await waitFor(() => expect(within(screen.getByTestId('group-Fun')).getByLabelText('Name of Power')).toBeInTheDocument());

    await user.click(screen.getByLabelText('Hide Games'));
    await waitFor(() => expect(api.sent('PATCH', '/api/categories/games')).toHaveLength(1));

    await moveItem(user, 'Fun', 'up');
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

  it('drags a category into another group', async () => {
    const api = setup({
      'PATCH /api/categories/rent': cat('rent', 'g2', 'Rent', 1),
      'PUT /api/categories/order': categories,
      'POST /api/categories': () => new Promise(() => undefined),
    });
    const { user } = renderApp('/settings/categories');
    await screen.findByTestId('group-Fun');
    // A category still being saved keeps its place, and is left out of the order sent.
    await user.type(screen.getByLabelText('Category in Fun name'), 'Films{Enter}');
    await screen.findByLabelText('Name of Films');
    const send = (name: string, event: unknown) => act(() => (lanes.current![name] as (event: unknown) => void)(event));
    send('onDragStart', { active: { id: 'rent' } });
    send('onDragOver', { active: { id: 'rent' }, over: { id: 'games' } });
    // Once it is in the group, it is over its own place there.
    send('onDragEnd', { active: { id: 'rent' }, over: { id: 'rent' } });
    await waitFor(() => expect(api.sent('PUT', '/api/categories/order')[0]?.body).toEqual({ ids: ['power', 'rent', 'games'] }));
    expect(api.sent('PATCH', '/api/categories/rent')[0]?.body).toEqual({ groupId: 'g2' });
  });

  it('reorders categories within a group', async () => {
    const api = setup({ 'PUT /api/categories/order': categories });
    const { user } = renderApp('/settings/categories');
    await moveItem(user, 'Power', 'up');
    await waitFor(() => expect(api.sent('PUT', '/api/categories/order')[0]?.body).toEqual({ ids: ['power', 'rent', 'games'] }));
    expect(api.sent('PATCH', '/api/categories/power')).toHaveLength(0);
    await moveItem(user, 'Rent', 'down');
    await waitFor(() => expect(api.sent('PUT', '/api/categories/order')).toHaveLength(2));
  });

  it('shows the budget straight away with new groups and categories', async () => {
    const waiting: (() => void)[] = [];
    setup({
      'GET /api/budget/2026-12': {
        month: '2026-12',
        readyToAssign: 0,
        income: 0,
        assigned: 0,
        activity: 0,
        available: 0,
        overspentLastMonth: 0,
        uncategorised: 0,
        groups: [{ id: 'g1', name: 'Bills', assigned: 0, activity: 0, available: 0, categories: [] }],
      },
      'GET /api/budget/2026-11': { status: 500, body: { error: 'No' } },
      'POST /api/groups': () => new Promise((resolve) => waiting.push(() => resolve({ id: 'g3', name: 'New', sortOrder: 3, potId: null }))),
      'POST /api/categories': () => new Promise((resolve) => waiting.push(() => resolve(cat('c', 'g1', 'Water', 3)))),
    });
    const { user } = renderApp('/settings/categories');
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
    renderApp('/settings/categories');
    expect(await screen.findByText(/Start by adding a category group/)).toBeInTheDocument();
  });

  it('shows load errors', async () => {
    mockApi({ 'GET /api/accounts': [], 'GET /api/categories': { status: 500, body: { error: 'Broken' } } });
    renderApp('/settings/categories');
    expect(await screen.findByText('Broken')).toBeInTheDocument();
  });
});
