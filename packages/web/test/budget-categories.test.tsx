import type { BudgetMonth, Category, CategoryGroup } from '@budget/core';
import { act, screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { arrangeBudget, moveAmongShown } from '../src/categoryEdits.ts';
import { fillShown } from '../src/components/Sortable.tsx';
import { choose, emptyBudget, mockApi, moveItem, placeholderOf, renderApp } from './harness.tsx';

// The props of the budget's DndContext, to send it the events a drag would.
const lanes = vi.hoisted(() => ({ current: null as Record<string, (event: unknown) => void> | null }));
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

const month = '2026-12';
const group = (id: string, name: string, sortOrder: number, potId: string | null = null): CategoryGroup => ({ id, name, sortOrder, potId });
const cat = (id: string, groupId: string, name: string, sortOrder: number, extra: Partial<Category> = {}): Category => ({
  id,
  groupId,
  name,
  sortOrder,
  hidden: false,
  potId: null,
  ...extra,
});

const start = () => ({
  groups: [group('g1', 'Bills', 1, 'pot-1'), group('g2', 'Old', 2), group('g3', 'Fun', 3)],
  categories: [
    cat('rent', 'g1', 'Rent', 1),
    cat('water', 'g1', 'Water', 2, { hidden: true }),
    cat('power', 'g1', 'Power', 3),
    // Every category of Old is hidden, so the budget leaves the group out.
    cat('gym', 'g2', 'Gym', 4, { hidden: true }),
    cat('games', 'g3', 'Games', 5),
  ],
});

const pots = {
  settings: { accountId: 'acc-1', enabled: false, bufferPotId: null, minimums: {} },
  pots: [
    { id: 'pot-1', name: 'Bills pot', balance: 0 },
    { id: 'pot-2', name: 'Holiday pot', balance: 0 },
  ],
  accounts: [],
  plan: null,
  error: null,
};

/** A server that keeps what it's told, so what's refetched shows it. */
function setup(extra: Record<string, unknown> = {}) {
  const data = start();
  const change = (list: { id: string }[], id: string) => (request: { body: object }) =>
    Object.assign(list.find((item) => item.id === id) as object, request.body);
  const api = mockApi({
    'GET /api/accounts': [],
    'GET /api/pots': pots,
    'GET /api/categories': () => data,
    [`GET /api/budget/${month}`]: () => arrangeBudget(emptyBudget(month) as BudgetMonth, data),
    ...Object.fromEntries(data.categories.map(({ id }) => [`PATCH /api/categories/${id}`, change(data.categories, id)])),
    ...Object.fromEntries(data.groups.map(({ id }) => [`PATCH /api/groups/${id}`, change(data.groups, id)])),
    'PUT /api/categories/order': [],
    'PUT /api/groups/order': [],
    ...extra,
  });
  return { api, data };
}

async function open(user: UserEvent, button: string | RegExp, dialog: string) {
  await waitFor(() => expect(screen.getByRole('button', { name: button })).toBeEnabled());
  await user.click(screen.getByRole('button', { name: button }));
  return screen.findByRole('dialog', { name: dialog });
}

const rename = async (user: UserEvent, panel: HTMLElement, name: string) => {
  const field = within(panel).getByLabelText('Name');
  await user.clear(field);
  if (name) await user.type(field, name);
};

describe('categories on the budget', () => {
  it('keeps what isn’t shown in its place when the rest is put in order', () => {
    expect(fillShown(['a', 'x', 'b', 'c'], ['c', 'a', 'b'])).toEqual(['c', 'x', 'a', 'b']);
    const data = start();
    const shown = (...items: string[][]) => [
      { id: 'g1', items: items[0]! },
      { id: 'g3', items: items[1]! },
    ];
    expect(moveAmongShown(data, 'power', shown(['power', 'rent'], ['games']))).toEqual({
      id: 'power',
      groupId: null,
      ids: ['power', 'water', 'rent', 'gym', 'games'],
    });
    expect(moveAmongShown(data, 'rent', shown(['power'], ['rent', 'games']))).toEqual({
      id: 'rent',
      groupId: 'g3',
      ids: ['water', 'power', 'gym', 'rent', 'games'],
    });
  });

  it('adds a group and a category, which show at once', async () => {
    const { api } = setup({
      'POST /api/groups': () => new Promise(() => undefined),
      'POST /api/categories': () => new Promise(() => undefined),
    });
    const { user } = renderApp(`/budget/${month}`);
    let panel = await open(user, 'Add group', 'New category group');
    expect(within(panel).getByRole('button', { name: 'Add' })).toBeDisabled();
    await user.type(within(panel).getByLabelText('Name'), ' Savings {Enter}');
    expect(await screen.findByTestId('group-Savings')).toBeInTheDocument();
    expect(api.sent('POST', '/api/groups')[0]?.body).toEqual({ name: 'Savings' });
    // It can't be changed until the server has saved it.
    expect(screen.getByRole('button', { name: 'Edit Savings' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Savings' })).toBeDisabled();

    panel = await open(user, 'Add a category to Bills', 'New category in Bills');
    await user.type(within(panel).getByLabelText('Name'), 'Phone');
    await user.click(within(panel).getByRole('button', { name: 'Add' }));
    expect(await screen.findByTestId('category-Phone')).toBeInTheDocument();
    expect(api.sent('POST', '/api/categories')[0]?.body).toEqual({ groupId: 'g1', name: 'Phone' });
    expect(screen.getByRole('button', { name: 'Edit Phone' })).toBeDisabled();
  });

  it('changes a category’s name, pot and group together', async () => {
    const { api } = setup();
    const { user } = renderApp(`/budget/${month}`);
    const panel = await open(user, 'Edit Rent', 'Edit Rent');
    const pot = await within(panel).findByLabelText('Pot for Rent', { selector: 'input' });
    expect(placeholderOf(pot)).toBe('Bills pot (group’s pot)');
    await rename(user, panel, '');
    expect(within(panel).getByRole('button', { name: 'Save' })).toBeDisabled();
    await rename(user, panel, 'Mortgage');
    await choose(user, panel, 'Pot for Rent', 'Holiday pot');
    await choose(user, panel, 'Group', 'Fun');
    await user.click(within(panel).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.sent('PUT', '/api/categories/order')[0]?.body.ids).toEqual(['water', 'power', 'gym', 'games', 'rent']));
    expect(api.sent('PATCH', '/api/categories/rent').map((request) => request.body)).toEqual([
      { name: 'Mortgage', potId: 'pot-2' },
      { groupId: 'g3' },
    ]);
    expect(await screen.findByTestId('category-Mortgage')).toBeInTheDocument();
  }, 20_000);

  it('hides a category, and brings back hidden ones', async () => {
    const { api } = setup();
    const { user } = renderApp(`/budget/${month}`);
    let panel = await open(user, 'Edit Games', 'Edit Games');
    await user.click(within(panel).getByRole('switch', { name: 'Hide from the budget' }));
    await user.click(within(panel).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByTestId('category-Games')).not.toBeInTheDocument());
    expect(api.sent('PATCH', '/api/categories/games')[0]?.body).toEqual({ hidden: true });

    panel = await open(user, 'Hidden categories (3)', 'Hidden categories');
    for (const name of ['Games', 'Gym', 'Water']) await user.click(within(panel).getByRole('button', { name: `Show ${name}` }));
    expect(await within(panel).findByText('Nothing is hidden now.')).toBeInTheDocument();
    expect(screen.getByTestId('category-Water')).toBeInTheDocument();
    expect(screen.getByTestId('group-Old')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Hidden categories/ })).not.toBeInTheDocument();
  }, 20_000);

  it('changes a group’s name and pot, and sends nothing when nothing changed', async () => {
    const { api } = setup();
    const { user } = renderApp(`/budget/${month}`);
    let panel = await open(user, 'Edit Fun', 'Edit Fun');
    await rename(user, panel, 'Treats');
    await within(panel).findByLabelText('Pot for Fun', { selector: 'input' });
    await choose(user, panel, 'Pot for Fun', 'Holiday pot');
    await user.click(within(panel).getByRole('button', { name: 'Save' }));
    await screen.findByTestId('group-Treats');
    expect(api.sent('PATCH', '/api/groups/g3')[0]?.body).toEqual({ name: 'Treats', potId: 'pot-2' });

    panel = await open(user, 'Edit Bills', 'Edit Bills');
    await user.click(within(panel).getByRole('button', { name: 'Save' }));
    panel = await open(user, 'Edit Power', 'Edit Power');
    await user.click(within(panel).getByRole('button', { name: 'Save' }));
    panel = await open(user, 'Edit Power', 'Edit Power');
    await user.click(within(panel).getByRole('button', { name: 'Cancel' }));
    expect(api.requests.filter((request) => request.method === 'PATCH')).toHaveLength(1);
  }, 20_000);

  it('leaves pots out until there’s an account that has them', async () => {
    setup({ 'GET /api/pots': { ...pots, settings: { ...pots.settings, accountId: null }, pots: [] } });
    const { user } = renderApp(`/budget/${month}`);
    const panel = await open(user, 'Edit Rent', 'Edit Rent');
    expect(within(panel).queryByText('Pot')).not.toBeInTheDocument();
  });

  it('moves categories and groups with their handles, past hidden ones, but not while searching', async () => {
    const { api } = setup();
    const { user } = renderApp(`/budget/${month}`);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Move Power' })).toBeEnabled());
    await moveItem(user, 'Power', 'up');
    await waitFor(() =>
      expect(api.sent('PUT', '/api/categories/order')[0]?.body).toEqual({ ids: ['power', 'water', 'rent', 'gym', 'games'] }),
    );
    await moveItem(user, 'Fun', 'up');
    await waitFor(() => expect(api.sent('PUT', '/api/groups/order')[0]?.body).toEqual({ ids: ['g3', 'g2', 'g1'] }));

    await user.type(screen.getByLabelText('Search categories'), 'Power');
    expect(screen.getByRole('button', { name: 'Move Power' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Edit Power' })).toBeEnabled();
  });

  it('drags a category into another group', async () => {
    const { api } = setup();
    renderApp(`/budget/${month}`);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Move Rent' })).toBeEnabled());
    const send = (name: string, event: unknown) => act(() => lanes.current![name]!(event));
    send('onDragStart', { active: { id: 'rent' } });
    send('onDragOver', { active: { id: 'rent' }, over: { id: 'games' } });
    send('onDragEnd', { active: { id: 'rent' }, over: { id: 'rent' } });
    await waitFor(() => expect(api.sent('PUT', '/api/categories/order')[0]?.body.ids).toEqual(['water', 'power', 'gym', 'rent', 'games']));
    expect(api.sent('PATCH', '/api/categories/rent')[0]?.body).toEqual({ groupId: 'g3' });
  });
});
