import { act, renderHook, waitFor } from '@testing-library/react';
import { completeQuery } from '@budget/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMatchPreview } from '#src/components/domain/rules/MatchPreview/useMatchPreview.ts';
import { useQueryEditor } from '#src/components/domain/rules/QueryEditor/useQueryEditor.ts';
import { useCompletion } from '#src/components/domain/rules/QueryInput/useCompletion.ts';
import { useCursor } from '#src/components/domain/rules/QueryInput/useCursor.ts';
import { useQueryInput } from '#src/components/domain/rules/QueryInput/useQueryInput.ts';
import { useQueryValues } from '#src/components/domain/rules/QueryInput/useQueryValues.ts';
import { useSearchText } from '#src/components/domain/rules/QueryInput/useSearchText.ts';
import { suggestValues } from '#src/components/domain/rules/QueryInput/suggest-values.ts';
import { useSuggestions } from '#src/components/domain/rules/QueryInput/useSuggestions.ts';
import { useQueryColours } from '#src/components/domain/rules/QueryText/useQueryColours.ts';
import { useQueryText } from '#src/components/domain/rules/QueryText/useQueryText.ts';
import { account, transaction } from '#test/support/harness.tsx';
import { runHook } from '#test/support/run-hook.tsx';

afterEach(() => {
  vi.useRealTimers();
});

const NOTHING_KNOWN = () => [];

describe('useMatchPreview', () => {
  it('forgets the result once the query changes', async () => {
    const query = { current: 'payee = Cafe' };
    const hook = runHook(() => useMatchPreview({ query: query.current }), {
      routes: { 'POST /api/rules/preview': { count: 3 } },
    });
    await hook.act(({ preview }) => preview.mutateAsync('payee = Cafe'));
    expect(hook.current().result).toEqual({ count: 3 });
    query.current = 'payee = Pub';
    hook.rerender();
    expect(hook.current().result).toBeUndefined();
  });
});

const matched = (value: string, isRule: boolean) =>
  runHook(() => useQueryEditor({ value, rule: isRule })).current().matched;

describe('useQueryEditor', () => {
  it('previews a search as it is, and a rule by its conditions', () => {
    expect(matched('payee = Cafe', false)).toBe('payee = Cafe');
    expect(matched('set category = Food where payee = Cafe', true)).toBe('payee = Cafe');
    expect(matched('nonsense', true)).toBe('');
  });
});

describe('useQueryValues', () => {
  const routes = {
    'GET /api/accounts': [account()],
    'GET /api/categories': { groups: [], categories: [{ id: 'food', name: 'Food' }] },
  };

  it('gives the values of a field, from what’s loaded and the rows shown', async () => {
    const hook = runHook(() => useQueryValues({ rows: [transaction({ memo: 'Lunch' })] }), {
      routes,
    });
    await waitFor(() => {
      expect(hook.current()('account')).toEqual(['Current']);
    });
    expect(hook.current()('memo')).toEqual(['Lunch']);
  });

  it('leaves out categories a rule can’t set', async () => {
    const hook = runHook(() => useQueryValues({ rule: true }), { routes });
    await waitFor(() => {
      expect(hook.current()('category')).toEqual(['Ready to Assign', 'Food']);
    });
  });
});

const searching = (value = '') => {
  vi.useFakeTimers();
  const onSearch = vi.fn();
  const hook = renderHook((shown: string) => useSearchText({ value: shown, onSearch }), {
    initialProps: value,
  });
  const type = (text: string) => {
    act(() => {
      hook.result.current.setText(text);
      hook.result.current.setPaused(false);
    });
  };
  const pause = () => {
    act(() => {
      vi.advanceTimersByTime(400);
    });
  };
  return { ...hook, onSearch, type, pause };
};

describe('useSearchText', () => {
  it('searches after a pause in typing', () => {
    const { onSearch, type, pause } = searching();
    type('payee = Cafe ');
    expect(onSearch).not.toHaveBeenCalled();
    pause();
    expect(onSearch).toHaveBeenCalledExactlyOnceWith('payee = Cafe');
  });

  it('says what’s wrong after a pause, without searching', () => {
    const { result, onSearch, type, pause } = searching();
    type('payee =');
    expect(result.current.problem).toBeNull();
    pause();
    expect(result.current.problem).toBeTypeOf('string');
    act(() => {
      result.current.search();
    });
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('follows a search made elsewhere, keeping the space being typed', () => {
    const { result, rerender, type } = searching('payee = Cafe');
    type('payee = Pub ');
    rerender('payee = Pub');
    expect(result.current.text).toBe('payee = Pub ');
    rerender('payee = Tesco');
    expect(result.current.text).toBe('payee = Tesco');
  });
});

describe('useSuggestions', () => {
  it('steps round the suggestions, until they’re dismissed', () => {
    const { result } = renderHook(() =>
      useSuggestions({
        completion: completeQuery('direction = ', 12),
        valuesFor: () => ['in', 'out'],
      }),
    );
    expect(result.current.isShowing).toBe(false);
    act(() => {
      result.current.track(true);
    });
    expect(result.current.isShowing).toBe(false);
    act(() => {
      result.current.restart();
    });
    expect(result.current.activeIndex).toBe(-1);
    const { length } = result.current.suggestions;
    expect(length).toBeGreaterThan(0);
    act(() => {
      result.current.step(-1);
    });
    expect(result.current.activeIndex).toBe(length - 1);
    act(() => {
      result.current.dismiss();
    });
    expect(result.current.isShowing).toBe(false);
    act(() => {
      result.current.restart();
    });
    expect(result.current).toMatchObject({ isShowing: true, activeIndex: -1 });
    act(() => {
      result.current.step(1);
    });
    expect(result.current.activeIndex).toBe(0);
    act(() => {
      result.current.track(false);
      result.current.track(true);
    });
    expect(result.current.isShowing).toBe(false);
  });
});

describe('useCursor', () => {
  it('moves the field’s cursor, and follows where it’s put and scrolled', () => {
    const { result } = renderHook(() => useCursor(3));
    expect(result.current.cursor).toBe(3);
    const input = document.createElement('input');
    input.value = 'payee = Cafe';
    result.current.input.current = input;
    result.current.mirror.current = document.createElement('div');
    act(() => {
      result.current.moveCursor(5);
    });
    expect(input.selectionStart).toBe(5);
    input.setSelectionRange(8, 8);
    act(() => {
      result.current.track();
    });
    expect(result.current.cursor).toBe(8);
  });
});

describe('useCompletion', () => {
  it('looks past a suggestion just taken to what comes next, until the text or cursor changes', () => {
    const { result, rerender } = renderHook(
      (position) => useCompletion({ complete: completeQuery, ...position }),
      {
        initialProps: { text: 'pay', cursor: 3 },
      },
    );
    expect(result.current.completion).toMatchObject({
      expect: 'term',
      prefix: 'pay',
      from: 0,
      to: 3,
    });
    act(() => {
      expect(result.current.take({ insert: 'payee' })).toEqual({ text: 'payee', cursor: 5 });
    });
    rerender({ text: 'payee', cursor: 5 });
    expect(result.current.completion).toMatchObject({
      expect: 'operator',
      prefix: '',
      from: 5,
      to: 5,
    });
    rerender({ text: 'payee', cursor: 3 });
    expect(result.current.completion).toMatchObject({ expect: 'term', prefix: 'pay' });
    rerender({ text: 'payees', cursor: 5 });
    expect(result.current.completion.expect).toBe('term');
  });
});

describe('useQueryInput', () => {
  it('types, takes a suggestion and searches', () => {
    const onSearch = vi.fn();
    const { result } = renderHook(() =>
      useQueryInput({ value: '', valuesFor: NOTHING_KNOWN, onSearch }),
    );
    act(() => {
      result.current.choices.track(true);
      result.current.type({ target: { value: 'pay', selectionStart: 3 } } as never);
    });
    expect(result.current.text).toBe('pay');
    const press = (key: string) => {
      act(() => {
        result.current.onKeyDown({ key, preventDefault: vi.fn() } as never);
      });
    };
    press('Enter');
    expect(onSearch).not.toHaveBeenCalledWith('payee');
    press('ArrowDown');
    press('ArrowDown');
    press('Enter');
    expect(result.current.text).toMatch(/^payee/);
    act(() => {
      result.current.type({ target: { value: 'payee = Cafe', selectionStart: 12 } } as never);
    });
    press('Escape');
    press('Enter');
    expect(onSearch).toHaveBeenCalledWith('payee = Cafe');
  });
});

describe('useQueryColours', () => {
  it('has a colour for every part of a query', () => {
    const colours = renderHook(useQueryColours).result.current;
    expect(Object.keys(colours)).toEqual([
      'keyword',
      'field',
      'operator',
      'value',
      'text',
      'bracket',
      'error',
    ]);
    expect(renderHook(useQueryText).result.current.colours).toEqual(colours);
  });
});

describe('useQueryText', () => {
  it('gives the theme too', () => {
    expect(renderHook(useQueryText).result.current.token).toHaveProperty('colorError');
  });
});

describe('suggestValues', () => {
  it('suggests nothing where the query names no field', () => {
    expect(suggestValues(completeQuery('', 0), () => ['Cafe'])).toEqual([]);
    expect(suggestValues(completeQuery('payee = ', 8), () => ['Cafe'])).toEqual([
      { kind: 'value', label: 'Cafe', insert: 'Cafe' },
    ]);
  });
});
