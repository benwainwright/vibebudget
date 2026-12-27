import type { CategoryExplanation, Transaction } from '@budget/core';
import { render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Providers } from '#src/app/Providers/Providers.tsx';
import { tokenStore } from '#src/api/token-store.ts';
import { WhyCategory } from '#src/components/domain/transactions/WhyCategory/WhyCategory.tsx';
import { account, closeDialog, mockApi, openMenu, page, renderApp } from './support/harness.tsx';

const categories = [
  { id: 'rent', groupId: 'g1', name: 'Rent', sortOrder: 1, hidden: false, potId: null },
  { id: 'fun', groupId: 'g1', name: 'Fun', sortOrder: 2, hidden: false, potId: null },
];
const accounts = [account(), account({ id: 'acc-2', name: 'Savings' })];

const transaction = {
  id: 't1',
  accountId: 'acc-1',
  date: '2026-12-02',
  amount: -120_000,
  payee: 'Landlord',
  memo: '',
  note: '',
  tags: [],
  categoryId: 'rent',
  categoryByHand: false,
  recurringId: null,
  transferAccountId: null,
  source: 'bank',
} as unknown as Transaction;

const nothing: CategoryExplanation = {
  categoryId: null,
  rename: null,
  otherLinkedSchedule: null,
  schedules: [],
  rules: [],
  payeeCategoryId: null,
  automaticCategoryId: null,
  source: 'none',
};

const rule = ({
  id,
  outcome,
  overrides = {},
}: {
  id: string;
  outcome: CategoryExplanation['rules'][number]['outcome'];
  overrides?: Partial<CategoryExplanation['rules'][number]>;
}) => ({
  id,
  name: id,
  categoryId: 'fun',
  transferAccountId: null,
  outcome,
  ...overrides,
});

function show(why: unknown, shown: Partial<Transaction> = {}) {
  mockApi({ 'GET /api/transactions/t1/category-explanation': why });
  tokenStore.set('test-token');
  render(
    <Providers env="test">
      <WhyCategory
        transaction={{ ...transaction, ...shown }}
        categories={categories as never}
        accounts={accounts as never}
      />
    </Providers>,
  );
}

async function explain(why: Partial<CategoryExplanation>, shown: Partial<Transaction> = {}) {
  show({ ...nothing, ...why }, shown);
  const heading = await screen.findByRole('heading', { level: 3 });
  return heading.parentElement?.textContent;
}

describe('Why this category?', () => {
  it('opens from a transaction’s menu and goes through each step in order', async () => {
    mockApi({
      'GET /api/accounts': accounts,
      'GET /api/categories': {
        groups: [{ id: 'g1', name: 'Bills', sortOrder: 1, potId: null }],
        categories,
      },
      'GET /api/transactions': page([transaction]),
      'GET /api/transactions/t1/category-explanation': {
        categoryId: 'rent',
        rename: { from: 'LANDLORD LTD 123', ruleName: 'Tidy name' },
        otherLinkedSchedule: 'Old rent',
        schedules: [
          { id: 's1', name: 'Rent', categoryId: 'rent', outcome: 'sets-category' },
          { id: 's2', name: 'Spare', categoryId: null, outcome: 'earlier-schedule' },
        ],
        rules: [
          rule({ id: 'Tidy name', outcome: 'no-category', overrides: { categoryId: null } }),
          rule({ id: 'Fun stuff', outcome: 'schedule-first' }),
          rule({
            id: 'To savings',
            outcome: 'disabled',
            overrides: { categoryId: 'transfer', transferAccountId: 'acc-2' },
          }),
        ],
        payeeCategoryId: 'fun',
        automaticCategoryId: 'rent',
        source: 'schedule',
      } satisfies CategoryExplanation,
    });
    const { user } = renderApp('/transactions?accountId=all');
    await openMenu(user, 'Landlord');
    await user.click(await screen.findByRole('menuitem', { name: 'Why this category?' }));
    const dialog = await screen.findByRole('dialog', { name: 'Why this category?' });
    expect(await within(dialog).findByRole('heading', { name: 'Rent' })).toBeInTheDocument();
    expect(dialog).toHaveTextContent('From the scheduled payment “Rent”.');
    const [renamed, schedule, ruled, lastUsed] = within(dialog).getAllByRole('listitem');
    expect(renamed).toHaveTextContent('RenamedFrom “LANDLORD LTD 123” by “Tidy name”');
    expect(schedule).toHaveTextContent(
      'Scheduled payment“Rent” gives Rent“Spare” matches too, but comes later in the listStill linked to “Old rent”, from before',
    );
    expect(ruled).toHaveTextContent(
      'Rule“Fun stuff” would give Fun, but the scheduled payment comes first“To savings” matches, but is turned off',
    );
    expect(ruled).not.toHaveTextContent('Tidy name');
    expect(lastUsed).toHaveTextContent('Last usedFun, for “Landlord”');
    expect(within(dialog).getAllByLabelText('This decided it')).toHaveLength(1);
    expect(within(schedule as HTMLElement).getByLabelText('This decided it')).toBeInTheDocument();
  });

  it('leaves the category free to change afterwards', async () => {
    let saved = transaction;
    const api = mockApi({
      'GET /api/accounts': accounts,
      'GET /api/categories': {
        groups: [{ id: 'g1', name: 'Bills', sortOrder: 1, potId: null }],
        categories,
      },
      'GET /api/transactions': () => page([saved]),
      'GET /api/transactions/t1/category-explanation': {
        ...nothing,
        categoryId: 'rent',
        source: 'other',
      },
      'PATCH /api/transactions/t1': ({ body }: { body: Partial<Transaction> }) =>
        (saved = { ...saved, ...body }),
    });
    const { user } = renderApp('/transactions');
    await openMenu(user, 'Landlord');
    await user.click(await screen.findByText('Why this category?'));
    await screen.findByText(/No scheduled payment or rule gives it this now/);
    await closeDialog(user);

    await user.click(screen.getByRole('button', { name: /^Category for Landlord:/ }));
    await user.click(await screen.findByRole('option', { name: 'Fun' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/transactions/t1')).toHaveLength(1);
    });
    expect(api.sent('PATCH', '/api/transactions/t1')[0]?.body).toEqual({
      categoryId: 'fun',
      transferAccountId: null,
    });
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Category for Landlord: Fun' }),
      ).toBeInTheDocument();
    });
  }, 20_000);

  it('says when nothing matches', async () => {
    await explain({});
    expect(screen.getByText('No rule renamed it')).toBeInTheDocument();
    expect(screen.getAllByText('None match')).toHaveLength(2);
    expect(screen.getByText('Nothing earlier for “Landlord”')).toBeInTheDocument();
    expect(screen.queryByLabelText('This decided it')).not.toBeInTheDocument();
  });

  it.each([
    [{ from: 'LL', ruleName: null }, 'From “LL”, but not by a current rule'],
    [{ from: '', ruleName: 'Tidy name' }, 'From a blank name by “Tidy name”'],
    [
      { from: null, ruleName: 'Tidy name' },
      'Perhaps by “Tidy name”, but the bank’s name wasn’t kept',
    ],
  ])('says how it got its name from %o', async (...[rename, text]) => {
    await explain({ rename });
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it.each([
    [
      { schedules: [{ id: 's1', name: 'Rent', categoryId: null, outcome: 'links-only' }] },
      '“Rent” matches, but has no category to give',
    ],
    [
      { rules: [rule({ id: 'Second', outcome: 'earlier-rule' })] },
      '“Second” would give Fun, but comes later in the list',
    ],
    [
      { rules: [rule({ id: 'Self', outcome: 'same-account' })] },
      '“Self” is skipped, as it would be a transfer to this same account',
    ],
  ] as const)('says what else matched: %o', async (...[why, text]) => {
    await explain(why as never);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it.each([
    [
      { source: 'rule', rules: [rule({ id: 'Fun stuff', outcome: 'sets-category' })] },
      {},
      'RentFrom the rule “Fun stuff”.',
    ],
    [
      { source: 'payee' },
      {},
      'RentNo scheduled payment or rule gives it one, so it took the category last used for “Landlord”.',
    ],
    [
      { source: 'split' },
      { splits: [{ categoryId: 'rent', amount: -1, payee: '', transferAccountId: null }] },
      'Split: RentYou split it yourself, so scheduled payments and rules leave it alone.',
    ],
    [
      { source: 'none', categoryId: null },
      {},
      'UncategorisedNo scheduled payment or rule matches, and its payee had no category when it came in.',
    ],
    [
      { source: 'none', categoryId: null, automaticCategoryId: 'fun' },
      {},
      'UncategorisedYour scheduled payments and rules would now give it Fun. Apply rules on the Rules page fills it in.',
    ],
    [
      { source: 'other', categoryId: 'transfer' },
      { categoryId: 'transfer', transferAccountId: 'acc-2' },
      'Transfer: SavingsNo scheduled payment or rule gives it this now.',
    ],
    [
      { source: 'other', automaticCategoryId: 'fun' },
      {},
      'RentYour scheduled payments and rules have changed since, and would now give it Fun. Apply rules on the Rules page changes it.',
    ],
    [
      { source: 'hand' },
      {},
      'RentYou chose this yourself, so scheduled payments and rules leave it alone. Choose no category to hand it back to them.',
    ],
  ] as const)('explains a category from %o', async (...[why, shown, text]) => {
    expect(await explain({ categoryId: 'rent', ...why } as never, shown as never)).toContain(text);
  });

  it('says when it can’t explain', async () => {
    show({ status: 404, body: { error: 'Transaction not found' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Transaction not found');
  });
});
