import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'bun:test';
import { Returning } from '#src/components/core/FirstRows/returning-context.ts';
import { useStartOfList } from '#src/pages/TransactionsPage/useStartOfList.ts';

interface ListProperties {
  readonly searched: string;
  readonly isEmpty?: boolean;
}

function List({ searched, isEmpty = false }: ListProperties) {
  const start = useStartOfList(searched);
  return isEmpty ? null : <div ref={start} />;
}

const listFor = (searched: string, isReturning = false) => (
  <Returning.Provider value={isReturning}>
    <List searched={searched} />
  </Returning.Provider>
);

describe('useStartOfList', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the start of the list each time the search changes, but not on going back', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    const { rerender } = render(listFor(''));
    scroll.mockClear();
    rerender(listFor('shop'));
    expect(scroll.mock.calls).toEqual([[{ block: 'nearest' }]]);
    rerender(listFor('shop'));
    expect(scroll).toHaveBeenCalledOnce();
    rerender(listFor('', true));
    expect(scroll).toHaveBeenCalledOnce();
  });

  it('does nothing without a list', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    render(<List searched="shop" isEmpty />);
    expect(scroll).not.toHaveBeenCalled();
  });
});
