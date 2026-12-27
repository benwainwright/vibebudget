import { act, renderHook, waitFor } from '@testing-library/react';
import {
  EMPTY_OVERLAY,
  scenarioMonth,
  valueFor,
  type Scenario,
  type ScenarioOverlay,
  type ScenarioPayment,
} from '@budget/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { REAL } from '#src/pages/ForecastPage/real-budget.ts';
import { useForecastPage } from '#src/pages/ForecastPage/useForecastPage.ts';
import { blankPayment, type Base } from '#src/pages/ForecastPage/scenario/scenario.ts';
import { useScenarioCell } from '#src/pages/ForecastPage/ScenarioCell/useScenarioCell.ts';
import { useScenarioTarget } from '#src/pages/ForecastPage/ScenarioCell/ScenarioTarget/useScenarioTarget.ts';
import { useScenarioGrid } from '#src/pages/ForecastPage/ScenarioGrid/useScenarioGrid.ts';
import { useScenarioIncome } from '#src/pages/ForecastPage/ScenarioIncome/useScenarioIncome.ts';
import { useOverlay } from '#src/pages/ForecastPage/ScenarioPanel/ScenarioEditor/useOverlay.ts';
import { useRemoveScenario } from '#src/pages/ForecastPage/ScenarioPanel/ScenarioEditor/useRemoveScenario.ts';
import { useSaveScenario } from '#src/pages/ForecastPage/ScenarioPanel/ScenarioEditor/useSaveScenario.ts';
import { useScenarioEditor } from '#src/pages/ForecastPage/ScenarioPanel/ScenarioEditor/useScenarioEditor.ts';
import { useShownMonths } from '#src/pages/ForecastPage/ScenarioPanel/ScenarioEditor/useShownMonths.ts';
import { useScenarioPanel } from '#src/pages/ForecastPage/ScenarioPanel/useScenarioPanel.ts';
import { usePaymentFields } from '#src/pages/ForecastPage/ScenarioPaymentForm/usePaymentFields.ts';
import { useScenarioPaymentForm } from '#src/pages/ForecastPage/ScenarioPaymentForm/useScenarioPaymentForm.ts';
import { onPhone } from '#test/support/harness.tsx';
import { base as savedBase, existing, today } from '#test/support/scenarios.tsx';
import { runHook, submitted } from '#test/support/run-hook.tsx';

const base = savedBase as unknown as Base;
const payment = (fields: Partial<ScenarioPayment> = {}): ScenarioPayment => ({
  ...blankPayment({ categoryId: null, date: '2027-01-01', frequency: 'monthly' }),
  id: 'pay',
  name: 'New job',
  amount: 300_000,
  ...fields,
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useForecastPage', () => {
  it('keeps the scenario in the address', async () => {
    const hook = runHook(useForecastPage, {
      path: '/forecast?months=6',
      routes: { 'GET /api/scenarios': [existing()] },
    });
    await waitFor(() => {
      expect(hook.current().scenarios.data).toHaveLength(1);
    });
    expect(hook.current().scenario).toBeNull();
    await hook.act(({ show }) => {
      show('s1');
    });
    expect(hook.address()).toBe('/forecast?months=6&scenario=s1');
    expect(hook.current().scenario).toMatchObject({ name: 'New job' });
    await hook.act(({ show }) => {
      show(REAL);
    });
    expect(hook.address()).toBe('/forecast?months=6');
  });
});

const cellOf = (categoryId: string | null) =>
  renderHook(() =>
    useScenarioCell({
      base,
      overlay: EMPTY_OVERLAY,
      applied: base.recurring,
      categoryId,
      month: '2026-12',
    }),
  ).result;

it('knows what the category needs, and what’s paid from it', () => {
  const result = cellOf('food');
  expect(result.current).toMatchObject({
    need: 40_000,
    rule: { amount: 40_000 },
    own: null,
    list: [],
  });
  act(() => {
    result.current.add('one-off');
  });
  expect(result.current.edited).toMatchObject({
    kind: 'one-off',
    payment: { categoryId: 'food', date: today },
  });
  act(() => {
    result.current.stopEditing();
  });
  expect(result.current.edited).toBeNull();
});

describe('useScenarioCell', () => {
  it('changes a payment there already is', () => {
    const { result } = renderHook(() =>
      useScenarioCell({
        base,
        overlay: EMPTY_OVERLAY,
        applied: base.recurring,
        categoryId: 'rent',
        month: '2027-01',
      }),
    );
    const [first] = result.current.list;
    act(() => {
      result.current.edit(first as never);
    });
    expect(result.current.edited).toMatchObject({
      kind: 'recurring',
      replaces: { name: 'Rent bill' },
    });
  });

  it('has no target without a category', () => {
    expect(cellOf(null).current).toMatchObject({ cell: null, rule: null, own: null });
  });
});

const targeting = (overlay: ScenarioOverlay = EMPTY_OVERLAY) => {
  const onChange = vi.fn();
  const cell = scenarioMonth({ base, overlay, month: '2026-12', today }).cells.get('food') as never;
  const { result } = renderHook(() =>
    useScenarioTarget({ overlay, cell, month: '2026-12', onChange }),
  );
  return { result, onChange };
};

describe('useScenarioTarget', () => {
  it('sets a target for good, or for the month alone', () => {
    const { result, onChange } = targeting();
    const rule = {
      kind: 'monthly',
      mode: 'refill',
      amount: 500,
      dueDate: null,
      repeat: true,
      every: 1,
      unit: 'month',
    } as const;
    result.current.save(rule);
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ targets: [expect.objectContaining({ amount: 500, until: null })] }),
    );
    act(() => {
      result.current.setJust(true);
    });
    result.current.save(rule);
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ targets: [expect.objectContaining({ until: '2026-12' })] }),
    );
  });

  it('knows a target set here, and can take one away', () => {
    const { result, onChange } = targeting();
    expect(result.current.isSetHere).toBe(false);
    result.current.remove?.();
    const [[changed]] = onChange.mock.calls as [[ScenarioOverlay]];
    expect(changed.targets).toMatchObject([{ categoryId: 'food', amount: null }]);
    expect(targeting(changed).result.current).toMatchObject({ isSetHere: true, remove: undefined });
  });
});

describe('useScenarioGrid', () => {
  it('puts groups and categories in order, without empty groups, and opens and closes them', () => {
    const months = ['2026-12', '2027-01'];
    const { result } = renderHook(() => useScenarioGrid({ base, overlay: EMPTY_OVERLAY, months }));
    expect(
      result.current.groups.map(({ name, categories }) => [
        name,
        categories.map((category) => category.name),
      ]),
    ).toEqual([
      ['Bills', ['Rent']],
      ['Everyday', ['Food', 'Holiday', 'Old']],
    ]);
    expect(result.current.planned).toHaveLength(2);
    const toggle = () => {
      act(() => {
        result.current.toggle('g1');
      });
    };
    toggle();
    expect(result.current.closed.has('g1')).toBe(true);
    toggle();
    expect(result.current.closed.has('g1')).toBe(false);
  });
});

const coming = (overlay: ScenarioOverlay) => {
  const { applied } = renderHook(() =>
    useOverlay({ scenario: { overlay } as Scenario, base, onChanged: vi.fn() }),
  ).result.current;
  return renderHook(() => useScenarioIncome({ base, overlay, applied })).result;
};

describe('useScenarioIncome', () => {
  it('lists the real income, and the scenario’s own', () => {
    const result = coming({
      ...EMPTY_OVERLAY,
      payments: [payment(), payment({ id: 'cost', amount: -100 })],
    });
    expect(result.current.real.map(({ schedule, isLeft }) => [schedule.name, isLeft])).toEqual([
      ['Salary', true],
    ]);
    expect(result.current.own.map(({ payment: own }) => own.name)).toEqual(['New job']);
    act(() => {
      result.current.edit({ payment: payment(), replaces: null });
    });
    expect(result.current.edited).toMatchObject({ kind: 'income' });
    act(() => {
      result.current.stopEditing();
    });
    expect(result.current.edited).toBeNull();
  });

  it('leaves out real income the scenario replaces from the start', () => {
    const replaced = payment({ recurringId: 'Salary', date: today });
    expect(
      coming({
        ...EMPTY_OVERLAY,
        payments: [replaced],
        stopped: [{ recurringId: 'Salary', from: today }],
      }).current.real,
    ).toEqual([]);
  });
});

describe('useOverlay', () => {
  it('applies each change, and says there’s been one', () => {
    const onChanged = vi.fn();
    const { result } = renderHook(() => useOverlay({ scenario: null, base, onChanged }));
    expect(result.current.applied).toHaveLength(base.recurring.length);
    act(() => {
      result.current.change({ ...EMPTY_OVERLAY, payments: [payment()] });
    });
    expect(onChanged).toHaveBeenCalledOnce();
    expect(result.current.applied).toHaveLength(base.recurring.length + 1);
    expect([result.current.categoryName('food'), result.current.categoryName(null)]).toEqual([
      'Food',
      'Uncategorised',
    ]);
  });
});

describe('useRemoveScenario', () => {
  it('takes it off the list', async () => {
    const onDeleted = vi.fn();
    const hook = runHook(() => useRemoveScenario(onDeleted), {
      routes: { 'DELETE /api/scenarios/s1': { ok: true } },
    });
    hook.queryClient.setQueryData(['scenarios'], [existing(), { ...existing(), id: 's2' }]);
    await hook.act((remove) => {
      remove('s1');
      expect(onDeleted).toHaveBeenCalledOnce();
    });
    expect(hook.queryClient.getQueryData(['scenarios'])).toMatchObject([{ id: 's2' }]);
    await waitFor(() => {
      expect(hook.api.sent('DELETE', '/api/scenarios/s1')).toHaveLength(1);
    });
  });
});

describe('useSaveScenario', () => {
  it.each([
    { scenario: null, method: 'POST', path: '/api/scenarios' },
    { scenario: existing(), method: 'PUT', path: '/api/scenarios/s1' },
  ])('saves with $method', async ({ scenario, method, path }) => {
    const onSaved = vi.fn();
    const saved = { ...existing(), name: 'Renamed' };
    const hook = runHook(() => useSaveScenario({ scenario, onSaved }), {
      routes: { [`${method} ${path}`]: saved },
    });
    hook.queryClient.setQueryData(['scenarios'], [existing()]);
    await hook.act(({ mutateAsync }) => mutateAsync({ name: 'Renamed', overlay: EMPTY_OVERLAY }));
    expect(hook.queryClient.getQueryData(['scenarios'])).toEqual([saved]);
    expect(onSaved).toHaveBeenCalledWith('s1');
  });
});

describe('useScenarioEditor', () => {
  it('needs a name', async () => {
    const hook = runHook(
      () =>
        useScenarioEditor({
          scenario: null,
          base,
          onChanged: vi.fn(),
          onSaved: vi.fn(),
          onDeleted: vi.fn(),
        } as never),
      {
        routes: { 'POST /api/scenarios': existing() },
      },
    );
    expect(hook.current().isMissingName).toBe(false);
    await hook.act(({ submit }) => {
      submit();
    });
    expect(hook.current().isMissingName).toBe(true);
    await hook.act(({ setName }) => {
      setName(' New job ');
    });
    await hook.act(({ submit }) => {
      submit();
    });
    expect(hook.api.bodies('POST', '/api/scenarios')).toEqual([
      { name: 'New job', overlay: EMPTY_OVERLAY },
    ]);
  });
});

describe('useShownMonths', () => {
  it('shows several months, or one at a time on a phone', () => {
    const { result } = renderHook(() => useShownMonths(today));
    act(() => {
      result.current.setCount(2);
    });
    expect(result.current.months).toEqual(['2026-12', '2027-01']);
    onPhone();
    const phone = renderHook(() => useShownMonths(today)).result;
    act(() => {
      phone.current.setShown('2027-03');
    });
    expect(phone.current.months).toEqual(['2027-03']);
  });
});

describe('useScenarioPanel', () => {
  it('asks before throwing changes away', () => {
    const [onClose, onSaved, onDeleted] = [vi.fn(), vi.fn(), vi.fn()];
    const { result } = renderHook(() => useScenarioPanel({ onClose, onSaved, onDeleted }));
    const tell = (name: 'onChanged' | 'onClose' | 'onDeleted') => {
      act(() => {
        valueFor(result.current.outcomes, name)();
      });
    };
    tell('onChanged');
    tell('onClose');
    expect(result.current.leaving).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
    act(() => {
      result.current.outcomes.onSaved('s1');
    });
    expect(onSaved).toHaveBeenCalledWith('s1');
    tell('onClose');
    tell('onDeleted');
    expect(onDeleted).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});

const start = (fields: Partial<ScenarioPayment>) =>
  renderHook(() => usePaymentFields(payment(fields))).result.current;

describe('usePaymentFields', () => {
  it('leaves an amount of nothing blank', () => {
    expect(start({ amount: 0, frequency: 'once' })).toMatchObject({
      text: '',
      isOnce: true,
      until: '',
    });
    expect(start({ amount: -1250, until: '2027-06-01' })).toMatchObject({
      text: '12.50',
      isOnce: false,
      until: '2027-06-01',
    });
  });
});

describe('useScenarioPaymentForm', () => {
  it.each([
    { kind: 'income', amount: 1000 },
    { kind: 'one-off', amount: -1000 },
  ] as const)('says what’s wrong, then saves $kind', ({ kind, amount }) => {
    const onSave = vi.fn();
    const edited = {
      kind,
      payment: payment({ amount: 0 }),
      replaces: null,
      month: null,
      target: null,
    };
    const { result } = renderHook(() => useScenarioPaymentForm({ edited, today, onSave }));
    const submit = () => {
      act(() => {
        result.current.submit(submitted());
      });
    };
    submit();
    expect(result.current.show(result.current.problems.amount)).toBeTypeOf('string');
    expect(onSave).not.toHaveBeenCalled();
    act(() => {
      result.current.setText('10');
    });
    submit();
    expect(result.current.problems.amount).toBeUndefined();
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'New job', amount, until: null }),
    );
  });
});
