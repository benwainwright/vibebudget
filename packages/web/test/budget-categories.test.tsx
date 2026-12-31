import type * as DndCore from '@dnd-kit/core';
import { type Category, type CategoryGroup, findValueIfKnown } from '@budget/core';
import { act, screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'bun:test';
import { arrangeBudget } from '#src/budget/arrange-budget.ts';
import { moveAmongShown } from '#src/budget/move-among-shown.ts';
import { fillShown } from '#src/components/core/Sortable/lanes.ts';
import {
  choose,
  clearSelect,
  emptyBudget,
  mockApi,
  moveItem,
  placeholderOf,
  renderApp,
  chooseMore,
  pressOnceReady,
} from './support/harness.tsx';

const lanes = vi.hoisted(() => ({ current: null as Record<string, (event: unknown) => void> | null }));
vi.mock('@dnd-kit/core', async (original) => {
  const real = await original<typeof DndCore>();
  return {
    ...real,
    DndContext: (properties: Parameters<typeof real.DndContext>[0]) => {
      if (properties.onDragOver) {
        lanes.current = properties as never;
      }
      return createElement(real.DndContext, properties);
    },
  };
});

const month = '2026-12';
const group = ({
  id,
  name,
  sortOrder,
  potId = null,
}: {
  id: string;
  name: string;
  sortOrder: number;
  potId?: string | null;
}): CategoryGroup => ({ id, name, sortOrder, potId });
const cat = ({
  id,
  groupId,
  name,
  sortOrder,
  extra = {},
}: {
  id: string;
  groupId: string;
  name: string;
  sortOrder: number;
  extra?: Partial<Category>;
}): Category => ({
  id,
  groupId,
  name,
  sortOrder,
  hidden: false,
  potId: null,
  ...extra,
});

const start = () => ({
  groups: [
    group({ id: 'g1', name: 'Bills', sortOrder: 1, potId: 'pot-1' }),
    group({ id: 'g2', name: 'Old', sortOrder: 2 }),
    group({ id: 'g3', name: 'Fun', sortOrder: 3 }),
  ],
  categories: [
    cat({ id: 'rent', groupId: 'g1', name: 'Rent', sortOrder: 1 }),
    cat({ id: 'water', groupId: 'g1', name: 'Water', sortOrder: 2, extra: { hidden: true } }),
    cat({ id: 'power', groupId: 'g1', name: 'Power', sortOrder: 3 }),
    cat({ id: 'gym', groupId: 'g2', name: 'Gym', sortOrder: 4, extra: { hidden: true } }),
    cat({ id: 'games', groupId: 'g3', name: 'Games', sortOrder: 5 }),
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

const change = (list: { id: string }[], id: string) => (request: { body: object }) =>
  Object.assign(list.find((item) => item.id === id) as object, request.body);

function setup(extra: Record<string, unknown> = {}) {
  const data = start();
  const api = mockApi({
    'GET /api/accounts': [],
    'GET /api/pots': pots,
    'GET /api/categories': () => data,
    [`GET /api/budget/${month}`]: () => arrangeBudget(emptyBudget(month), data),
    ...Object.fromEntries(data.categories.map(({ id }) => [`PATCH /api/categories/${id}`, change(data.categories, id)])),
    ...Object.fromEntries(data.groups.map(({ id }) => [`PATCH /api/groups/${id}`, change(data.groups, id)])),
    'PUT /api/categories/order': [],
    'PUT /api/groups/order': [],
    ...extra,
  });
  return { api, data };
}

interface Opening {
  user: UserEvent;
  button: string;
  dialog: string;
}

async function open({ user, button, dialog }: Opening) {
  const [, item, name] = /^(Edit|Add category)(?: to)? (.+)/u.exec(button) ?? [];
  await (item === undefined || name === undefined ? pressOnceReady(user, button) : chooseMore({ user, name, item }));
  return screen.findByRole('dialog', { name: dialog });
}

const rename = async ({ user, panel, name }: { user: UserEvent; panel: HTMLElement; name: string }) => {
  const field = within(panel).getByLabelText('Name');
  await user.clear(field);
  if (name) {
    await user.type(field, name);
  }
};

const shown = (...items: string[][]) => [
  { id: 'g1', items: items[0]! },
  { id: 'g3', items: items[1]! },
];

const send = (name: string, event: unknown) => {
  act(() => {
    findValueIfKnown(lanes.current!, name)!(event);
  });
};

const moveTo = () => screen.findByLabelText('Move its transactions and money to', { selector: 'input' });

const look = async (name: string) => {
  const { user, unmount } = renderApp(`/budget/${month}`);
  const panel = await open({ user, button: `Edit ${name}`, dialog: `Edit ${name}` });
  const pot = await within(panel).findByLabelText(`Pot for ${name}`, { selector: 'input' });
  return { panel, pot, unmount };
};

describe('categories on the budget', () => {
  it('keeps what isn’t shown in its place when the rest is put in order', () => {
    expect(fillShown(['a', 'x', 'b', 'c'], ['c', 'a', 'b'])).toEqual(['c', 'x', 'a', 'b']);
    const data = start();
    expect(moveAmongShown({ categoriesData: data, id: 'power', shown: shown(['power', 'rent'], ['games']) })).toEqual({
      id: 'power',
      groupId: null,
      ids: ['power', 'water', 'rent', 'gym', 'games'],
    });
    expect(moveAmongShown({ categoriesData: data, id: 'rent', shown: shown(['power'], ['rent', 'games']) })).toEqual({
      id: 'rent',
      groupId: 'g3',
      ids: ['water', 'power', 'gym', 'rent', 'games'],
    });
  });

  it('starts an empty budget with its first group', async () => {
    const none = { groups: [], categories: [] };
    setup({ 'GET /api/categories': none, [`GET /api/budget/${month}`]: emptyBudget(month) });
    const { user } = renderApp(`/budget/${month}`);
    const panel = await open({ user, button: 'Add your first group', dialog: 'Add group' });
    expect(within(panel).getByLabelText('Name')).toBeInTheDocument();
  });

  it('adds a group and a category, which show at once', async () => {
    const { api } = setup({
      'POST /api/groups': () => new Promise(() => undefined),
      'POST /api/categories': () => new Promise(() => undefined),
    });
    const { user } = renderApp(`/budget/${month}`);
    let panel = await open({ user, button: 'Add group', dialog: 'Add group' });
    await user.click(within(panel).getByRole('button', { name: 'Add' }));
    expect(within(panel).getByText('Enter a name')).toBeInTheDocument();
    await user.type(within(panel).getByLabelText('Name'), ' Savings {Enter}');
    expect(await screen.findByTestId('group-Savings')).toBeInTheDocument();
    expect(api.sent('POST', '/api/groups')[0]?.body).toEqual({ name: 'Savings' });
    expect(screen.getByRole('button', { name: 'More for Savings' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Savings' })).toBeDisabled();

    panel = await open({ user, button: 'Add category to Bills', dialog: 'Add category to Bills' });
    await user.type(within(panel).getByLabelText('Name'), 'Phone');
    await user.click(within(panel).getByRole('button', { name: 'Add' }));
    expect(await screen.findByTestId('category-Phone')).toBeInTheDocument();
    expect(api.sent('POST', '/api/categories')[0]?.body).toEqual({ groupId: 'g1', name: 'Phone' });
    expect(screen.getByRole('button', { name: 'More for Phone' })).toBeDisabled();
  });

  it('changes a category’s name, pot and group together', async () => {
    const { api } = setup();
    const { user } = renderApp(`/budget/${month}`);
    const panel = await open({ user, button: 'Edit Rent', dialog: 'Edit Rent' });
    const pot = await within(panel).findByLabelText('Pot for Rent', { selector: 'input' });
    expect(placeholderOf(pot)).toBe('Bills pot (group’s pot)');
    await rename({ user, panel, name: '' });
    await user.click(within(panel).getByRole('button', { name: 'Save' }));
    expect(within(panel).getByText('Enter a name')).toBeInTheDocument();
    await rename({ user, panel, name: 'Mortgage' });
    await choose({ user, container: panel, label: 'Pot for Rent', option: 'Holiday pot' });
    await choose({ user, container: panel, label: 'Group', option: 'Fun' });
    await user.click(within(panel).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.bodies('PUT', '/api/categories/order')[0]).toMatchObject({ ids: ['water', 'power', 'gym', 'games', 'rent'] });
    });
    expect(api.bodies('PATCH', '/api/categories/rent')).toEqual([{ name: 'Mortgage', potId: 'pot-2' }, { groupId: 'g3' }]);
    expect(await screen.findByTestId('category-Mortgage')).toBeInTheDocument();
  }, 20_000);

  it('hides a category, and brings back hidden ones', async () => {
    const { api } = setup();
    const { user } = renderApp(`/budget/${month}`);
    let panel = await open({ user, button: 'Edit Games', dialog: 'Edit Games' });
    await user.click(within(panel).getByRole('switch', { name: 'Hide from the budget' }));
    await user.click(within(panel).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(screen.queryByTestId('category-Games')).not.toBeInTheDocument();
    });
    expect(api.sent('PATCH', '/api/categories/games')[0]?.body).toEqual({ hidden: true });

    panel = await open({ user, button: 'Hidden categories (3)', dialog: 'Hidden categories' });
    for (const name of ['Games', 'Gym', 'Water']) {
      await user.click(within(panel).getByRole('button', { name: `Show ${name}` }));
    }
    expect(await within(panel).findByText('Nothing is hidden now.')).toBeInTheDocument();
    expect(screen.getByTestId('category-Water')).toBeInTheDocument();
    expect(screen.getByTestId('group-Old')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Hidden categories/ })).not.toBeInTheDocument();
  }, 20_000);

  it('changes a group’s name and pot, and sends nothing when nothing changed', async () => {
    const { api } = setup();
    const { user } = renderApp(`/budget/${month}`);
    let panel = await open({ user, button: 'Edit Fun', dialog: 'Edit Fun' });
    await rename({ user, panel, name: 'Treats' });
    await within(panel).findByLabelText('Pot for Fun', { selector: 'input' });
    await choose({ user, container: panel, label: 'Pot for Fun', option: 'Holiday pot' });
    await user.click(within(panel).getByRole('button', { name: 'Save' }));
    await screen.findByTestId('group-Treats');
    expect(api.sent('PATCH', '/api/groups/g3')[0]?.body).toEqual({ name: 'Treats', potId: 'pot-2' });

    panel = await open({ user, button: 'Edit Bills', dialog: 'Edit Bills' });
    await user.click(within(panel).getByRole('button', { name: 'Save' }));
    panel = await open({ user, button: 'Edit Power', dialog: 'Edit Power' });
    await user.click(within(panel).getByRole('button', { name: 'Save' }));
    panel = await open({ user, button: 'Edit Power', dialog: 'Edit Power' });
    await user.click(within(panel).getByRole('button', { name: 'Cancel' }));
    expect(api.requests.filter((request) => request.method === 'PATCH')).toHaveLength(1);
  }, 20_000);

  it('leaves pots out until there’s an account that has them', async () => {
    setup({ 'GET /api/pots': { ...pots, settings: { ...pots.settings, accountId: null }, pots: [] } });
    const { user } = renderApp(`/budget/${month}`);
    const panel = await open({ user, button: 'Edit Rent', dialog: 'Edit Rent' });
    expect(within(panel).queryByText('Pot')).not.toBeInTheDocument();
  });

  it('moves categories and groups with their handles, past hidden ones, but not while searching', async () => {
    const { api } = setup();
    const { user } = renderApp(`/budget/${month}`);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Move Power' })).toBeEnabled();
    });
    await moveItem({ user, name: 'Power', direction: 'up' });
    await waitFor(() => {
      expect(api.sent('PUT', '/api/categories/order')[0]?.body).toEqual({ ids: ['power', 'water', 'rent', 'gym', 'games'] });
    });
    await moveItem({ user, name: 'Fun', direction: 'up' });
    await waitFor(() => {
      expect(api.sent('PUT', '/api/groups/order')[0]?.body).toEqual({ ids: ['g3', 'g2', 'g1'] });
    });

    await user.type(screen.getByLabelText('Search categories'), 'Power');
    expect(screen.getByRole('button', { name: 'Move Power' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'More for Power' })).toBeEnabled();
  });

  it('shows a category added while searching, by clearing the search', async () => {
    setup({ 'POST /api/categories': () => new Promise(() => undefined) });
    const { user } = renderApp(`/budget/${month}`);
    await user.type(await screen.findByLabelText('Search categories'), 'Games');
    const panel = await open({ user, button: 'Add category to Fun', dialog: 'Add category to Fun' });
    await user.type(within(panel).getByLabelText('Name'), 'Films{Enter}');
    expect(await screen.findByTestId('category-Films')).toBeInTheDocument();
    expect(screen.getByLabelText('Search categories')).toHaveValue('');
  });

  it('drags a category into another group', async () => {
    const { api } = setup({ 'POST /api/categories': () => new Promise(() => undefined) });
    const { user } = renderApp(`/budget/${month}`);
    const panel = await open({ user, button: 'Add category to Fun', dialog: 'Add category to Fun' });
    await user.type(within(panel).getByLabelText('Name'), 'Films{Enter}');
    await screen.findByTestId('category-Films');
    send('onDragStart', { active: { id: 'rent' } });
    send('onDragOver', { active: { id: 'rent' }, over: { id: 'games' } });
    send('onDragEnd', { active: { id: 'rent' }, over: { id: 'rent' } });
    await waitFor(() => {
      expect(api.bodies('PUT', '/api/categories/order')[0]).toMatchObject({ ids: ['water', 'power', 'gym', 'rent', 'games'] });
    });
    expect(api.sent('PATCH', '/api/categories/rent')[0]?.body).toEqual({ groupId: 'g3' });
  });

  it('says when pots can’t be read or there are none, and what a pot’s minimum keeps in it', async () => {
    let reply: object = { ...pots, pots: [], error: 'Monzo is down' };
    setup({ 'GET /api/pots': () => reply });
    let shown = await look('Rent');
    expect(placeholderOf(shown.pot)).toBe('Couldn’t load pots');
    expect(shown.pot).toBeDisabled();
    shown.unmount();
    reply = { ...pots, pots: [] };
    shown = await look('Rent');
    expect(placeholderOf(shown.pot)).toBe('No pots found');
    shown.unmount();
    reply = { ...pots, plan: { pots: [{ potId: 'pot-1', keptByMinimum: 20_000 }] } };
    shown = await look('Bills');
    expect(within(shown.panel).getByText(/£200\.00 more stays there, to keep the pot’s minimum\./)).toBeInTheDocument();
  }, 20_000);

  it('takes a group out of its pot', async () => {
    const { api } = setup();
    const { user } = renderApp(`/budget/${month}`);
    const panel = await open({ user, button: 'Edit Bills', dialog: 'Edit Bills' });
    await clearSelect(user, await within(panel).findByLabelText('Pot for Bills', { selector: 'input' }));
    await user.click(within(panel).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/groups/g1')[0]?.body).toEqual({ potId: null });
    });
  }, 20_000);

  it('deletes a category or a group, moving what it has to another category if asked', async () => {
    const { api, data } = setup({
      'DELETE /api/categories/power': () => {
        data.categories = data.categories.filter((category) => category.id !== 'power');
        return { ok: true };
      },
      'DELETE /api/groups/g1': () => {
        data.groups = data.groups.filter((item) => item.id !== 'g1');
        data.categories = data.categories.filter((category) => category.groupId !== 'g1');
        return { ok: true };
      },
      'DELETE /api/groups/g3': { ok: true },
      'DELETE /api/categories/rent': { ok: true },
    });
    const { user } = renderApp(`/budget/${month}`);

    let panel = await open({ user, button: 'Edit Power', dialog: 'Edit Power' });
    expect(within(panel).getByRole('button', { name: 'Delete Power' })).toHaveTextContent('Delete');
    await user.click(within(panel).getByRole('button', { name: 'Delete Power' }));
    await user.click(await moveTo());
    expect(screen.queryByRole('option', { name: 'Power' })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: 'Rent' }));
    const accountsRead = api.sent('GET', '/api/accounts').length;
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(screen.queryByTestId('category-Power')).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(api.sent('GET', '/api/accounts').length).toBeGreaterThan(accountsRead);
    });
    expect(api.sent('DELETE', '/api/categories/power')[0]?.query.get('moveTo')).toBe('rent');

    panel = await open({ user, button: 'Edit Rent', dialog: 'Edit Rent' });
    await user.click(within(panel).getByRole('button', { name: 'Delete Rent' }));
    await user.click(within(await screen.findByRole('tooltip')).getByRole('button', { name: 'Cancel' }));
    expect(api.sent('DELETE', '/api/categories/rent')).toHaveLength(0);
    await user.click(within(panel).getByRole('button', { name: 'Delete Rent' }));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(api.sent('DELETE', '/api/categories/rent')[0]?.query.get('moveTo')).toBeNull();
    });

    panel = await open({ user, button: 'Edit Bills', dialog: 'Edit Bills' });
    expect(within(panel).getByRole('button', { name: 'Delete Bills' })).toHaveTextContent('Delete');
    await user.click(within(panel).getByRole('button', { name: 'Delete Bills' }));
    expect(await screen.findByText('Delete Bills and its 2 categories? That includes 1 hidden. This can’t be undone.')).toBeInTheDocument();
    await user.click(await moveTo());
    await user.click(await screen.findByRole('option', { name: 'Games' }));
    await clearSelect(user, await moveTo());
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(screen.queryByTestId('group-Bills')).not.toBeInTheDocument();
    });
    expect(api.sent('DELETE', '/api/groups/g1')[0]?.query.get('moveTo')).toBeNull();

    panel = await open({ user, button: 'Edit Fun', dialog: 'Edit Fun' });
    await user.click(within(panel).getByRole('button', { name: 'Delete Fun' }));
    expect(await screen.findByText('Delete Fun and its 1 category? This can’t be undone.')).toBeInTheDocument();
    await user.click(await moveTo());
    await user.click(await screen.findByRole('option', { name: 'Gym' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(api.sent('DELETE', '/api/groups/g3')[0]?.query.get('moveTo')).toBe('gym');
    });
  }, 30_000);
});
