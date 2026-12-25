import type { CategoryExplanation, Transaction } from '@budget/core';
import { render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Providers } from '#src/app/Providers/Providers.tsx';
import { tokenStore } from '#src/api/token-store.ts';
import { WhyCategory } from '#src/components/WhyCategory/WhyCategory.tsx';
import { account, closeDialog, mockApi, page, renderApp } from './support/harness.tsx';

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
  payee: null,
  renamed: false,
  outcome,
  ...overrides,
});

async function explain(why: Partial<CategoryExplanation> | { status: number; body: unknown }, shown: Partial<Transaction> = {}) {
  mockApi({ 'GET /api/transactions/t1/category-explanation': 'status' in why ? why : { ...nothing, ...why } });
  tokenStore.set('test-token');
  render(
    <Providers env="test">
      <WhyCategory transaction={{ ...transaction, ...shown }} categories={categories as never} accounts={accounts as never} />
    </Providers>,
  );
  const alert = await screen.findByRole('alert');
  return alert.textContent;
}

describe('Why this category?', () => {
  it('opens from a transaction’s menu and goes through each step in order', async () => {
    mockApi({
      'GET /api/accounts': accounts,
      'GET /api/categories': { groups: [{ id: 'g1', name: 'Bills', sortOrder: 1, potId: null }], categories },
      'GET /api/transactions': page([transaction]),
      'GET /api/transactions/t1/category-explanation': {
        categoryId: 'rent',
        otherLinkedSchedule: 'Old rent',
        schedules: [
          { id: 's1', name: 'Rent', categoryId: 'rent', outcome: 'sets-category' },
          { id: 's2', name: 'Spare', categoryId: null, outcome: 'earlier-schedule' },
        ],
        rules: [
          rule({ id: 'Tidy name', outcome: 'no-category', overrides: { categoryId: null, payee: 'Landlord', renamed: true } }),
          rule({ id: 'Fun stuff', outcome: 'schedule-first' }),
          rule({ id: 'To savings', outcome: 'disabled', overrides: { categoryId: 'transfer', transferAccountId: 'acc-2' } }),
        ],
        payeeCategoryId: 'fun',
        automaticCategoryId: 'rent',
        source: 'schedule',
      } satisfies CategoryExplanation,
    });
    const { user } = renderApp('/transactions?accountId=all');
    await user.click(await screen.findByRole('button', { name: 'More for Landlord' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Why this category?' }));
    const dialog = await screen.findByRole('dialog', { name: 'Why this category?' });
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'The schedule “Rent” gave it Rent. A schedule’s category comes before any rule’s.',
    );
    const steps = within(dialog).getAllByRole('listitem');
    expect(steps.map((step) => step.textContent)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('“Tidy name” renamed it to “Landlord”.'),
        '“Rent” (Rent) matches first and gives the category, so rules’ categories are ignored.',
        '“Spare” (No category) matches too, but an earlier schedule claimed it.',
        '“Fun stuff” (Fun) matches, but the schedule’s category comes first.',
        '“To savings” (Transfer: Savings) matches, but is turned off.',
        expect.stringContaining('Fun, from the last earlier payment to “Landlord”.'),
      ]),
    );
    expect(dialog).toHaveTextContent('It’s linked to “Old rent”, which doesn’t come first now.');
  });

  it('leaves the category free to change afterwards', async () => {
    let saved = transaction;
    const api = mockApi({
      'GET /api/accounts': accounts,
      'GET /api/categories': { groups: [{ id: 'g1', name: 'Bills', sortOrder: 1, potId: null }], categories },
      'GET /api/transactions': () => page([saved]),
      'GET /api/transactions/t1/category-explanation': { ...nothing, categoryId: 'rent', source: 'other' },
      'PATCH /api/transactions/t1': ({ body }: { body: Partial<Transaction> }) => (saved = { ...saved, ...body }),
    });
    const { user } = renderApp('/transactions');
    await user.click(await screen.findByLabelText('More for Landlord'));
    await user.click(await screen.findByText('Why this category?'));
    await screen.findByText(/No rule or schedule gives it Rent now/);
    await closeDialog(user);

    await user.click(screen.getByLabelText('Category for Landlord'));
    await user.click(await screen.findByRole('option', { name: 'Fun' }));
    await waitFor(() => {
      expect(api.sent('PATCH', '/api/transactions/t1')).toHaveLength(1);
    });
    expect(api.sent('PATCH', '/api/transactions/t1')[0]?.body).toEqual({ categoryId: 'fun', transferAccountId: null });
    await waitFor(() => {
      expect(screen.getByLabelText('Category for Landlord')).toHaveValue('Fun');
    });
  }, 20_000);

  it('says when nothing matches', async () => {
    await explain({});
    expect(screen.getByText(/none renamed it/)).toBeInTheDocument();
    expect(screen.getAllByText(/none match/)).toHaveLength(2);
    expect(screen.getByText(/no earlier payment to “Landlord” has one/)).toBeInTheDocument();
  });

  it.each([
    [{ source: 'rule', rules: [rule({ id: 'Fun stuff', outcome: 'sets-category' })] }, {}, 'The rule “Fun stuff” gave it Rent.'],
    [{ source: 'payee' }, {}, 'No schedule or rule gives it a category, so it took Rent, the category last used for “Landlord”.'],
    [{ source: 'split' }, {}, 'It was split across categories by hand.'],
    [
      { source: 'none' },
      { categoryId: null },
      'It has no category: no schedule or rule matches, and its payee had no earlier category when it came in.',
    ],
    [
      { source: 'none', automaticCategoryId: 'fun' },
      { categoryId: null },
      'It has no category. The rules and schedules would now give it Fun: Apply rules on the Rules page fills it in.',
    ],
    [
      { source: 'other', categoryId: 'transfer' },
      { categoryId: 'transfer', transferAccountId: 'acc-2' },
      'No rule or schedule gives it Transfer: Savings now.',
    ],
    [
      { source: 'other', automaticCategoryId: 'fun' },
      {},
      'Rent isn’t what the rules and schedules give it now (Fun): they have changed since it got it. Apply rules on the Rules page changes it.',
    ],
    [{ source: 'hand' }, {}, 'You chose Rent yourself, so rules and schedules leave it alone. Choose no category to hand it back to them.'],
  ] as const)('explains a category from %o', async (...[why, shown, text]) => {
    expect(await explain({ categoryId: 'rent', ...why } as never, shown)).toContain(text);
  });

  it('says when it can’t explain', async () => {
    expect(await explain({ status: 404, body: { error: 'Transaction not found' } })).toBe('Transaction not found');
  });
});
