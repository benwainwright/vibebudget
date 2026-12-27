import { act, renderHook, waitFor } from '@testing-library/react';
import type { ExpectedPayment, RecurringSummary, Rule, TargetRule } from '@budget/core';
import { describe, expect, it, vi } from 'vitest';
import { useChangeFields } from '#src/components/domain/payments/ChangePayment/ChangeForm/useChangeFields.ts';
import { useChangeForm } from '#src/components/domain/payments/ChangePayment/ChangeForm/useChangeForm.ts';
import { useSaveChange } from '#src/components/domain/payments/ChangePayment/ChangeForm/useSaveChange.ts';
import { useFindSchedules } from '#src/components/features/scheduled-payments/FindSchedules/useFindSchedules.ts';
import { useSettle } from '#src/components/domain/payments/OverduePayment/Settle/useSettle.ts';
import { useSettlePayment } from '#src/components/domain/payments/OverduePayment/Settle/useSettlePayment.ts';
import { useRecurringFields } from '#src/components/domain/payments/RecurringForm/useRecurringFields.ts';
import { useRecurringForm } from '#src/components/domain/payments/RecurringForm/useRecurringForm.ts';
import { useSaveRecurring } from '#src/components/domain/payments/RecurringForm/useSaveRecurring.ts';
import { useRuleForm } from '#src/components/domain/rules/RuleForm/useRuleForm.ts';
import { useSaveRule } from '#src/components/domain/rules/RuleForm/useSaveRule.ts';
import { useScheduleSuggestions } from '#src/components/domain/payments/ScheduleSuggestions/useScheduleSuggestions.ts';
import { useTargetFields } from '#src/components/domain/targets/TargetEditor/TargetForm/useTargetFields.ts';
import { useTargetForm } from '#src/components/domain/targets/TargetEditor/TargetForm/useTargetForm.ts';
import { useTargetPanel } from '#src/components/domain/targets/TargetEditor/TargetPanel/useTargetPanel.ts';
import { useTargetEditor } from '#src/components/domain/targets/TargetEditor/useTargetEditor.ts';
import { transaction } from '#test/support/harness.tsx';
import { rent } from '#test/support/recurring-page.tsx';
import { categories, coffee, groups, londis } from '#test/support/rules-page.tsx';
import { runHook, submitted } from '#test/support/run-hook.tsx';

const ok = { ok: true };
const usual = { amount: -5000, categoryId: 'rent', isSalary: false };
const payment = (fields: Partial<ExpectedPayment> = {}): ExpectedPayment => ({
  recurringId: 's1',
  name: 'Rent',
  date: '2026-12-01',
  due: '2026-12-01',
  amount: -5000,
  status: 'late',
  splits: [],
  usual,
  ...fields,
});
const series = rent as unknown as RecurringSummary;
const CHANGE = '/api/recurring/s1/changes/2026-12-01';
const SETTLE = '/api/recurring/s1/payments/2026-12-01';

describe('useChangeFields', () => {
  it('starts from the payment, with the part that takes what’s left last', () => {
    const splits = [
      { categoryId: 'rent', amount: -4000 },
      { categoryId: 'power', amount: -1000 },
    ];
    const hook = runHook(() => useChangeFields(payment({ splits })));
    expect(hook.current()).toMatchObject({
      amountText: '50.00',
      parts: [
        { choice: 'power', amount: '10.00' },
        { choice: 'rent', amount: '40.00' },
      ],
      sign: -1,
    });
  });

  it.each([
    { amount: null, usual: { ...usual, amount: null, isSalary: true }, comesIn: true },
    { amount: null, usual: { ...usual, amount: null }, comesIn: false },
    { amount: 100, usual, comesIn: true },
  ])('knows whether money comes in: $comesIn', ({ comesIn, ...fields }) => {
    const { result } = renderHook(() => useChangeFields(payment(fields)));
    expect(result.current.isComesIn).toBe(comesIn);
  });
});

const changing = (fields: Partial<ExpectedPayment> = {}) => {
  const onDone = vi.fn();
  const hook = runHook(() => useChangeForm({ payment: payment(fields), onDone }), {
    routes: { [`PUT ${CHANGE}`]: ok, [`DELETE ${CHANGE}`]: ok },
  });
  return { hook, onDone };
};

describe('useChangeForm', () => {
  it('saves a new date and amount', async () => {
    const { hook, onDone } = changing();
    await hook.act(({ setDate, setAmountText }) => {
      setDate('2026-12-05');
      setAmountText('60');
    });
    await hook.act(({ submit }) => {
      submit(submitted());
    });
    expect(onDone).toHaveBeenCalledOnce();
    expect(hook.api.bodies('PUT', CHANGE)).toEqual([
      { date: '2026-12-05', amount: -6000, splits: [] },
    ]);
  });

  it('says what’s wrong once it’s tried, in the parts too', async () => {
    const { hook, onDone } = changing();
    await hook.act(({ setParts }) => {
      setParts([
        { choice: null, amount: '', payee: '' },
        { choice: 'rent', amount: '', payee: '' },
      ]);
    });
    expect(hook.current().shownParts).toEqual([]);
    await hook.act(({ submit }) => {
      submit(submitted());
    });
    expect(hook.current().shownParts[0]).toEqual({
      category: 'Choose a category',
      amount: 'Enter an amount, like 12.50',
    });
    expect(onDone).not.toHaveBeenCalled();
  });

  it('goes back to the usual payment only if it was changed', async () => {
    const unchanged = changing();
    await unchanged.hook.act(({ finish }) => {
      finish(null);
    });
    expect(unchanged.hook.api.sent('DELETE', CHANGE)).toHaveLength(0);
    const changed = changing({ date: '2026-12-05' });
    await changed.hook.act(({ finish }) => {
      finish(null);
    });
    expect(changed.hook.api.sent('DELETE', CHANGE)).toHaveLength(1);
  });
});

describe('useSaveChange', () => {
  it('shows the change on the schedule and in what’s coming up', async () => {
    const saving = Promise.withResolvers();
    const hook = runHook(() => useSaveChange(payment()), {
      routes: { [`PUT ${CHANGE}`]: () => saving.promise },
    });
    hook.queryClient.setQueryData(['recurring', 'upcoming', 'soon'], [payment()]);
    hook.queryClient.setQueryData(['recurring'], [{ ...series, next: payment() }]);
    await hook.act(({ mutate }) => {
      mutate({ date: '2026-12-09', amount: -100, splits: [] });
    });
    expect(hook.queryClient.getQueryData(['recurring', 'upcoming', 'soon'])).toMatchObject([
      { date: '2026-12-09', amount: -100 },
    ]);
    expect(hook.queryClient.getQueryData(['recurring'])).toMatchObject([{ nextDue: '2026-12-09' }]);
    saving.resolve(ok);
  });
});

describe('useSettle', () => {
  it('finds a transaction by payee, memo or amount, and settles with it', async () => {
    const onDone = vi.fn();
    const found = [
      transaction({ id: 't1', payee: 'Landlord', amount: -5000 }),
      transaction({ id: 't2', payee: 'Cafe', memo: 'lunch' }),
    ];
    const hook = runHook(() => useSettle({ payment: payment(), onDone }), {
      routes: {
        [`GET ${SETTLE}/options`]: found,
        [`POST ${SETTLE}`]: ok,
        'GET /api/accounts': [{ id: 'acc-1', name: 'Current' }],
      },
    });
    await waitFor(() => {
      expect(hook.current().found).toHaveLength(2);
      expect(hook.current().accountName('acc-1')).toBe('Current');
    });
    expect(hook.current().accountName('gone')).toBe('');
    for (const [search, id] of [
      ['LAND', 't1'],
      ['lunch', 't2'],
      ['50.00', 't1'],
    ] as const) {
      await hook.act(({ setSearch }) => {
        setSearch(search);
      });
      expect(hook.current().found.map((item) => item.id)).toEqual([id]);
    }
    await hook.act(({ choose }) => {
      choose('t1');
    });
    expect(onDone).toHaveBeenCalledOnce();
    expect(hook.api.bodies('POST', SETTLE)).toEqual([{ transactionId: 't1' }]);
  });
});

describe('useSettlePayment', () => {
  it.each([
    { transactionId: 't1', said: 'Matched Rent' },
    { transactionId: null, said: 'Dismissed Rent' },
  ])('says $said, and takes it off what’s coming up', async ({ transactionId, said }) => {
    const hook = runHook(() => useSettlePayment(payment()), { routes: { [`POST ${SETTLE}`]: ok } });
    hook.queryClient.setQueryData(
      ['recurring', 'upcoming', 'soon'],
      [payment(), payment({ date: '2027-01-01' })],
    );
    await hook.act(({ mutateAsync }) => mutateAsync(transactionId));
    expect(hook.queryClient.getQueryData(['recurring', 'upcoming', 'soon'])).toMatchObject([
      { date: '2027-01-01' },
    ]);
    expect(document.body).toHaveTextContent(said);
  });
});

describe('useFindSchedules', () => {
  it('starts open, looking through everything', async () => {
    const hook = runHook(useFindSchedules, { routes: { 'GET /api/recurring/suggestions': [] } });
    expect(hook.current().open).toBe(true);
    await waitFor(() => {
      expect(hook.current().suggestions.data).toEqual([]);
    });
    expect(hook.api.requests[0]?.query.get('scope')).toBe('all');
  });
});

describe('useScheduleSuggestions', () => {
  it('drops a suggestion from both lists', async () => {
    const hook = runHook(useScheduleSuggestions, {
      routes: { 'POST /api/recurring/suggestions/dismiss': ok },
    });
    for (const scope of ['recent', 'all']) {
      hook.queryClient.setQueryData(
        ['recurring', 'suggestions', scope],
        [{ key: 'k1' }, { key: 'k2' }],
      );
    }
    await hook.act(({ dismiss }) => dismiss.mutateAsync('k1'));
    expect(hook.queryClient.getQueryData(['recurring', 'suggestions', 'recent'])).toEqual([
      { key: 'k2' },
    ]);
    expect(hook.queryClient.getQueryData(['recurring', 'suggestions', 'all'])).toEqual([
      { key: 'k2' },
    ]);
  });
});

describe('useRecurringFields', () => {
  it('works out the next date from how often it repeats', async () => {
    const hook = runHook(() => useRecurringFields({ ...series, nextDate: null }));
    expect(hook.current()).toMatchObject({
      direction: 'outflow',
      amountText: '950.00',
      followsOn: '2026-12-01',
      nextShown: '2026-12-01',
    });
    await hook.act(({ setNextText }) => {
      setNextText('2026-12-09');
    });
    expect(hook.current().nextShown).toBe('2026-12-09');
    await hook.act(({ setFrequency }) => {
      setFrequency('once');
    });
    expect(hook.current()).toMatchObject({ followsOn: '', nextShown: '' });
  });
});

describe('useRecurringForm', () => {
  it('says what’s missing, then saves', async () => {
    const onDone = vi.fn();
    const hook = runHook(() => useRecurringForm({ series: null, onDone }), {
      routes: { 'POST /api/recurring': ok },
    });
    expect(hook.current().show('Wrong')).toBeUndefined();
    await hook.act(({ submit }) => {
      submit(submitted());
    });
    expect(hook.current().show('Wrong')).toBe('Wrong');
    expect(onDone).not.toHaveBeenCalled();
    await hook.act(({ setName, setQuery, setAnchorDate, setAmountText }) => {
      setName('Rent');
      setQuery('payee ~~ landlord');
      setAnchorDate('2026-11-01');
      setAmountText('950');
    });
    await hook.act(({ submit }) => {
      submit(submitted());
    });
    expect(onDone).toHaveBeenCalledOnce();
    expect(hook.api.bodies('POST', '/api/recurring')).toMatchObject([
      { name: 'Rent', amount: -95_000, anchorDate: '2026-11-01' },
    ]);
  });
});

describe('useSaveRecurring', () => {
  const saved = { ...series, name: 'Flat', nextDate: null };

  it('changes the schedule it’s given', async () => {
    const hook = runHook(() => useSaveRecurring(series), {
      routes: { 'PATCH /api/recurring/s1': ok },
    });
    hook.queryClient.setQueryData(['recurring'], [series, { ...series, id: 's2' }]);
    await hook.act(({ mutateAsync }) => mutateAsync(saved as never));
    expect(hook.queryClient.getQueryData(['recurring'])).toMatchObject([
      { name: 'Flat' },
      { name: 'Rent' },
    ]);
  });

  it('adds a new one, due from its first date', async () => {
    const hook = runHook(() => useSaveRecurring(null), { routes: { 'POST /api/recurring': ok } });
    hook.queryClient.setQueryData(['recurring'], []);
    await hook.act(({ mutateAsync }) => mutateAsync(saved as never));
    expect(hook.queryClient.getQueryData(['recurring'])).toMatchObject([
      { name: 'Flat', matched: 3 },
    ]);
  });
});

const pressSave = () =>
  ({
    preventDefault: vi.fn(),
    nativeEvent: { submitter: { getAttribute: () => 'save' } },
  }) as never;

describe('useRuleForm', () => {
  const routes = {
    'GET /api/accounts': [],
    'GET /api/categories': { groups, categories },
    'POST /api/rules': coffee,
    'POST /api/rules/apply': { changed: 0 },
  };
  it('refuses a statement it can’t read', async () => {
    const onDone = vi.fn();
    const hook = runHook(() => useRuleForm({ rule: null, onDone }), { routes });
    await hook.act(({ setName, setStatement }) => {
      setName('Coffee');
      setStatement('nonsense');
    });
    await hook.act(({ submit }) => {
      submit(pressSave());
    });
    expect(onDone).not.toHaveBeenCalled();
    expect(hook.api.sent('POST', '/api/rules')).toHaveLength(0);
  });

  it('saves a rule', async () => {
    const onDone = vi.fn();
    const hook = runHook(() => useRuleForm({ rule: null, onDone }), { routes });
    await waitFor(() => {
      expect(hook.queryClient.getQueryData(['categories'])).toBeDefined();
    });
    await hook.act(({ setName, setStatement }) => {
      setName('Coffee');
      setStatement('set category = Snacks where payee ~ coffee');
    });
    await hook.act(({ submit }) => {
      submit(pressSave());
    });
    expect(onDone).toHaveBeenCalledOnce();
    expect(hook.api.bodies('POST', '/api/rules')).toMatchObject([
      { name: 'Coffee', query: 'payee ~ coffee', categoryId: 'snacks' },
    ]);
  });
});

describe('useSaveRule', () => {
  const fields = { ...coffee, transferAccountId: null, name: 'Tea' };

  it('changes the rule it’s given, then applies it if asked', async () => {
    const hook = runHook(() => useSaveRule(coffee as unknown as Rule), {
      routes: { 'PATCH /api/rules/r2': coffee, 'POST /api/rules/apply': { changed: 1 } },
    });
    hook.queryClient.setQueryData(['rules'], [londis, coffee]);
    await hook.act(({ mutateAsync }) =>
      mutateAsync({ fields, isApplied: true, isOverwriting: true }),
    );
    expect(hook.queryClient.getQueryData(['rules'])).toMatchObject([
      { name: 'Londis' },
      { name: 'Tea' },
    ]);
    expect(hook.api.sent('POST', '/api/rules/apply')).toHaveLength(1);
  });

  it('adds a new one to the end', async () => {
    const hook = runHook(() => useSaveRule(null), { routes: { 'POST /api/rules': coffee } });
    hook.queryClient.setQueryData(['rules'], [londis]);
    await hook.act(({ mutateAsync }) =>
      mutateAsync({ fields, isApplied: false, isOverwriting: false }),
    );
    expect(hook.queryClient.getQueryData(['rules'])).toMatchObject([
      { name: 'Londis' },
      { name: 'Tea' },
    ]);
  });
});

const target = (fields: Partial<TargetRule> = {}): TargetRule => ({
  kind: 'monthly',
  mode: 'add',
  amount: 5000,
  dueDate: null,
  repeat: true,
  every: 1,
  unit: 'month',
  ...fields,
});

describe('useTargetFields', () => {
  it.each([
    { rule: null, expected: { text: '', day: 6, dayOfMonth: 31, date: '' } },
    {
      rule: target({ kind: 'weekly', dueDate: '2026-12-09' }),
      expected: { text: '50.00', day: 3, date: '' },
    },
    { rule: target({ dueDate: '2026-12-09' }), expected: { dayOfMonth: 9, date: '' } },
    {
      rule: target({ kind: 'yearly', dueDate: '2025-03-01', every: 1, unit: 'year' }),
      expected: { date: '2027-03-01' },
    },
    {
      rule: target({ kind: 'custom', dueDate: '2027-05-01', unit: 'week' }),
      expected: { date: '2027-05-01', unit: 'week' },
    },
  ])('starts from $rule.kind', ({ rule, expected }) => {
    expect(renderHook(() => useTargetFields(rule, '2026-12')).result.current).toMatchObject(
      expected,
    );
  });
});

describe('useTargetForm', () => {
  it('says what’s wrong, then saves', () => {
    const onSave = vi.fn();
    const { result } = renderHook(() => useTargetForm({ month: '2026-12', rule: null, onSave }));
    const submit = () => {
      act(() => {
        result.current.submit(submitted());
      });
    };
    submit();
    expect(result.current.show(result.current.problems.amount)).toBeTypeOf('string');
    expect(onSave).not.toHaveBeenCalled();
    act(() => {
      result.current.setKind('monthly');
      result.current.setText('25');
    });
    submit();
    expect(result.current.isShort).toBe(true);
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ kind: 'monthly', amount: 2500 }));
  });
});

const opening = (rule: TargetRule | null) => {
  const given = {
    setOpened: vi.fn(),
    setShown: vi.fn(),
    save: vi.fn(),
    onSnooze: vi.fn(),
    onAskAgain: vi.fn(),
  };
  return { ...given, panel: renderHook(() => useTargetPanel({ ...given, rule })).result.current };
};

describe('useTargetPanel', () => {
  it('closes before snoozing, and is gone once closed', () => {
    const { panel, setOpened, setShown, onSnooze } = opening(null);
    panel.snooze(true);
    expect(setOpened).toHaveBeenCalledWith(false);
    expect(onSnooze).toHaveBeenCalledWith(true);
    panel.closed();
    expect(setShown).toHaveBeenCalledWith(false);
  });

  it('closes before asking again for what was given up', () => {
    const { panel, setOpened, onAskAgain } = opening(null);
    panel.askAgain();
    expect(setOpened).toHaveBeenCalledWith(false);
    expect(onAskAgain).toHaveBeenCalledOnce();
  });

  it('can only remove a target there is', () => {
    expect(opening(null).panel.remove).toBeUndefined();
    const { panel, save } = opening(target());
    panel.remove?.();
    expect(save).toHaveBeenCalledWith(null);
  });
});

describe('useTargetEditor', () => {
  it.each([
    { need: 500, funded: 200, snoozed: false, toGo: 300 },
    { need: 500, funded: 900, snoozed: false, toGo: 0 },
    { need: 500, funded: 200, snoozed: true, toGo: 0 },
    { need: null, funded: 200, snoozed: false, toGo: 0 },
  ])('has $toGo to go', ({ toGo, ...input }) => {
    const onSave = vi.fn();
    const { result } = renderHook(() => useTargetEditor({ ...input, onSave }));
    expect(result.current.toGo).toBe(toGo);
    act(() => {
      result.current.setOpened(true);
    });
    act(() => {
      result.current.save(null);
    });
    expect(result.current.opened).toBe(false);
    expect(onSave).toHaveBeenCalledWith(null);
  });
});
