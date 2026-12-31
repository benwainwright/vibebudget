import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'bun:test';
import { useButtonLink } from '#src/components/core/ButtonLink/useButtonLink.ts';
import { buildPlainChoice } from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { useOptionKeys } from '#src/components/domain/categories/CategorySheet/useOptionKeys.ts';
import { buildTipPlace } from '#src/components/core/Tips/tip-place.ts';
import { useTips } from '#src/components/core/Tips/useTips.ts';
import { nameTip, addTip } from '#src/lib/tip.ts';

const pass = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

function Page() {
  const { shown } = useTips();
  return (
    <>
      <button type="button" {...addTip('Funds everything')}>
        <span>Auto budget</span>
      </button>
      <button type="button" {...nameTip('Settings')} />
      <button type="button" {...addTip(undefined)}>
        Plain
      </button>
      <div role="tooltip" data-bubble>
        {shown?.text}
      </div>
    </>
  );
}

const hover = (element: Element, pointerType = 'mouse') => {
  fireEvent(element, Object.assign(new MouseEvent('pointerover', { bubbles: true }), { pointerType }));
};

const bubble = () => screen.getByRole('tooltip');
const auto = () => screen.getByText('Auto budget');

describe('useTips', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    render(<Page />);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('explains what the mouse rests on, until it leaves', () => {
    hover(auto());
    pass(300);
    expect(bubble()).toBeEmptyDOMElement();
    pass(100);
    expect(bubble()).toHaveTextContent('Funds everything');
    hover(bubble());
    pass(400);
    expect(bubble()).toHaveTextContent('Funds everything');
    hover(screen.getByText('Plain'));
    pass(400);
    expect(bubble()).toBeEmptyDOMElement();
  });

  it('leaves out fingers, and what has gone by the time it would show', () => {
    hover(auto(), 'touch');
    pass(400);
    expect(bubble()).toBeEmptyDOMElement();
    hover(auto());
    vi.spyOn(auto().parentElement!, 'isConnected', 'get').mockReturnValue(false);
    pass(400);
    expect(bubble()).toBeEmptyDOMElement();
  });

  it('explains what the keyboard reaches, until Escape', () => {
    const button = screen.getByRole('button', { name: 'Settings' });
    act(() => {
      button.focus();
    });
    pass(0);
    expect(bubble()).toHaveTextContent('Settings');
    fireEvent.keyDown(button, { key: 'a' });
    expect(bubble()).toHaveTextContent('Settings');
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(bubble()).toBeEmptyDOMElement();
  });

  it('says nothing for what is focused by pressing it, or isn’t on the page itself', () => {
    const button = screen.getByRole('button', { name: 'Settings' });
    vi.spyOn(button, 'matches').mockReturnValue(false);
    fireEvent.focusIn(button);
    fireEvent.focusIn(document);
    pass(0);
    expect(bubble()).toBeEmptyDOMElement();
  });
});

describe('tipPlace', () => {
  it('goes under what it explains, or over it near the bottom, and stays on the screen', () => {
    expect(buildTipPlace(new DOMRect(400, 100, 40, 20))).toEqual({ left: 420, top: 126 });
    expect(buildTipPlace(new DOMRect(0, innerHeight - 30, 40, 20))).toEqual({ left: 140, bottom: 36 });
  });
});

function LinkButton() {
  const { href, onClick } = useButtonLink('/transactions');
  return (
    <a href={href} onClick={onClick}>
      Go from {useLocation().pathname}
    </a>
  );
}

describe('useButtonLink', () => {
  it('goes there itself, unless it’s asked for a new tab', () => {
    render(
      <MemoryRouter>
        <LinkButton />
      </MemoryRouter>,
    );
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/transactions');
    expect(fireEvent.click(link, { ctrlKey: true })).toBe(true);
    expect(link).toHaveTextContent('Go from /');
    expect(fireEvent.click(link)).toBe(false);
    expect(link).toHaveTextContent('Go from /transactions');
  });
});

const press = (key: string) => {
  fireEvent.keyDown(document.activeElement!, { key });
};

const stops = () => screen.queryAllByRole('option').filter((option) => option.tabIndex === 0);

describe('useOptionKeys', () => {
  const choices = ['Food', 'Rent', 'Fun'].map((name) => buildPlainChoice({ id: name, name }));

  function Sheet({ names }: { readonly names: readonly string[] }) {
    const shown = choices.filter(({ name }) => names.includes(name));
    const { sheet, stop, onReach } = useOptionKeys(shown, 'Rent');
    return (
      <div ref={sheet}>
        <input aria-label="Search" />
        {shown.map(({ id }) => (
          <button
            key={id}
            type="button"
            role="option"
            aria-selected={false}
            tabIndex={id === stop ? 0 : -1}
            onFocus={() => {
              onReach(id);
            }}
          >
            {id}
          </button>
        ))}
      </div>
    );
  }

  it('makes the list one stop, and goes along it with the arrows, Home and End', () => {
    render(<Sheet names={['Food', 'Rent', 'Fun']} />);
    const search = screen.getByRole('textbox');
    const [food, , fun] = screen.getAllByRole('option');
    expect(stops()).toEqual([screen.getByText('Rent')]);
    act(() => {
      search.focus();
    });
    press('End');
    expect(search).toHaveFocus();
    press('ArrowDown');
    expect(food).toHaveFocus();
    expect(stops()).toEqual<unknown>([food]);
    press('End');
    press('ArrowDown');
    expect(fun).toHaveFocus();
    press('Home');
    press('x');
    expect(food).toHaveFocus();
    press('ArrowUp');
    expect(search).toHaveFocus();
  });

  it('stops at the first when the chosen one isn’t listed, and nowhere when none are', () => {
    const { rerender } = render(<Sheet names={['Food', 'Fun']} />);
    expect(stops()).toEqual([screen.getByText('Food')]);
    rerender(<Sheet names={[]} />);
    act(() => {
      screen.getByRole('textbox').focus();
    });
    press('ArrowDown');
    expect(screen.getByRole('textbox')).toHaveFocus();
  });
});
