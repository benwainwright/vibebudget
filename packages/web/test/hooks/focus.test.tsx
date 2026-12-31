import { buildOpensPopUp } from '#src/components/core/PopUp/opens-pop-up.ts';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'bun:test';
import { Announcer } from '#src/components/core/Announcer/Announcer.tsx';
import { useAnnouncer } from '#src/components/core/Announcer/useAnnouncer.ts';
import { useChoiceList } from '#src/components/core/ChoiceList/useChoiceList.ts';
import { SkipLink } from '#src/components/features/frame/Layout/SkipLink.tsx';
import { useKeptFocus } from '#src/components/features/frame/Layout/useKeptFocus.ts';
import { useSidebar } from '#src/components/features/frame/Layout/useSidebar.ts';
import { useTitleFocus } from '#src/components/features/frame/Layout/useTitleFocus.ts';
import { PopUp } from '#src/components/core/PopUp/PopUp.tsx';
import { usePopUp } from '#src/components/core/PopUp/usePopUp.ts';
import { usePopUpOpener } from '#src/components/core/PopUp/usePopUpOpener.ts';
import { moveOnWithTab } from '#src/lib/tab-moves-on.ts';
import { useProblems } from '#src/lib/useProblems.ts';
import { announce } from '#src/notify/announce.ts';
import { useAnnounced } from '#src/notify/useAnnounced.ts';

const NO_BREAK_SPACE = '\u{A0}';

const button = (name: string) => screen.getByRole('button', { name });

interface ListProperties {
  readonly names: readonly string[];
}

function List({ names }: ListProperties) {
  useKeptFocus();
  return (
    <main>
      <input aria-label="Search" />
      <div data-testid="list">
        {names.map((name) => (
          <p key={name}>
            <button type="button" aria-label={name.replace(/ .*/, '')}>
              {name}
            </button>
          </p>
        ))}
      </div>
    </main>
  );
}

const afterRemoving = async ({ from, to, focus }: { from: string[]; to: string[]; focus: string }) => {
  const { rerender, unmount } = render(<List names={from} />);
  act(() => {
    screen.getByText(focus).focus();
  });
  rerender(<List names={to} />);
  await act(async () => {
    await Promise.resolve();
  });
  const { textContent, tagName } = document.activeElement as HTMLElement;
  unmount();
  return textContent || tagName;
};

describe('useKeptFocus', () => {
  it('goes to what comes next when what has the focus disappears, or to the last there is', async () => {
    expect(await afterRemoving({ from: ['One', 'Two', 'Three'], to: ['One', 'Three'], focus: 'Two' })).toBe('Three');
    expect(await afterRemoving({ from: ['One', 'Two', 'Three'], to: ['Two', 'Three'], focus: 'One' })).toBe('Two');
    expect(await afterRemoving({ from: ['One', 'Two', 'Three'], to: ['One', 'Two'], focus: 'Three' })).toBe('Two');
  });

  it('follows something drawn again somewhere else, by its name', async () => {
    expect(await afterRemoving({ from: ['Rent here', 'Fun', 'Car'], to: ['Fun', 'Car', 'Rent there'], focus: 'Rent here' })).toBe(
      'Rent there',
    );
  });

  it('leaves the focus alone when something else disappears, or it was never placed', async () => {
    expect(await afterRemoving({ from: ['One', 'Two'], to: ['One'], focus: 'One' })).toBe('One');
    const { rerender } = render(<List names={['One']} />);
    rerender(<List names={[]} />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(document.body).toHaveFocus();
  });

  it('opens a keyboard on a phone only for someone using one', async () => {
    const { rerender } = render(<List names={['One']} />);
    vi.spyOn(HTMLElement.prototype, 'matches').mockImplementation(function isMatching(
      this: HTMLElement,
      selector: string,
    ): this is HTMLElement {
      return selector !== ':focus-visible' && Element.prototype.matches.call(this, selector);
    });
    act(() => {
      button('One').focus();
    });
    fireEvent.pointerUp(button('One'));
    rerender(<List names={[]} />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByLabelText('Search')).not.toHaveFocus();
  });

  it('puts the focus back on something taken out and put in again', async () => {
    render(<List names={['One', 'Two']} />);
    const one = button('One');
    const parent = one.parentElement!;
    act(() => {
      one.focus();
      one.remove();
      parent.append(one);
    });
    await waitFor(() => {
      expect(one).toHaveFocus();
    });
  });
});

function Opener({ content }: { readonly content: React.ReactNode }) {
  const { opener, isOpen, setIsOpen } = usePopUpOpener();
  return (
    <>
      <PopUp label="More" content={content} placement="bottom" isOpen={isOpen} setIsOpen={setIsOpen} opener={opener}>
        <button type="button" {...buildOpensPopUp(isOpen)} ref={opener}>
          Open
        </button>
      </PopUp>
      <button type="button">After</button>
    </>
  );
}

const openWith = async (content: React.ReactNode) => {
  const user = userEvent.setup();
  render(<Opener content={content} />);
  await user.click(button('Open'));
  const panel = await screen.findByRole('dialog', { name: 'More' });
  await waitFor(() => {
    expect(panel).toHaveFocus();
  });
  return { user, panel };
};

describe('usePopUp', () => {
  it('goes on from its button after the last thing in it, and back to it before the first', async () => {
    const { user, panel } = await openWith(
      <>
        <button type="button">First</button>
        <button type="button">Last</button>
      </>,
    );
    await user.tab();
    expect(within(panel).getByText('First')).toHaveFocus();
    await user.tab();
    await user.tab();
    expect(button('After')).toHaveFocus();
    await waitFor(() => {
      expect(button('Open')).toHaveAttribute('aria-expanded', 'false');
    });
    await user.click(button('Open'));
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'More' })).toHaveFocus();
    });
    await user.tab({ shift: true });
    expect(button('Open')).toHaveFocus();
  });

  it('leaves the focus where it is if it’s already in, or gone somewhere else', async () => {
    const { user, panel } = await openWith(<button type="button">First</button>);
    await user.keyboard('a');
    await user.click(within(panel).getByText('First'));
    await user.click(button('After'));
    expect(button('After')).toHaveFocus();
    const inside = document.createElement('div');
    inside.append(document.createElement('button'));
    document.body.append(inside);
    const { result } = renderHook(() => usePopUp({ isOpen: true, close: vi.fn(), opener: { current: null } }));
    result.current.panel.current = inside;
    inside.querySelector('button')!.focus();
    result.current.enter(true);
    expect(inside.querySelector('button')).toHaveFocus();
    inside.remove();
  });
});

describe('a pop-up that isn’t drawn yet', () => {
  it('has nowhere to put the focus', () => {
    const { result } = renderHook(() => usePopUp({ isOpen: true, close: vi.fn(), opener: { current: null } }));
    result.current.enter(true);
    expect(document.body).toHaveFocus();
  });
});

describe('tabMovesOn', () => {
  it('keeps only Tab from what the control is in', () => {
    const onKeyDown = vi.fn();
    render(
      <div role="group" onKeyDown={onKeyDown}>
        <input aria-label="Payee" onKeyDown={moveOnWithTab} />
      </div>,
    );
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Tab' });
    expect(onKeyDown).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
    expect(onKeyDown).toHaveBeenCalledOnce();
  });
});

describe('usePopUpOpener', () => {
  it('starts closed unless told otherwise', () => {
    expect(renderHook(() => usePopUpOpener()).result.current.isOpen).toBe(false);
    expect(renderHook(() => usePopUpOpener(true)).result.current.isOpen).toBe(true);
  });
});

function Menu({ isOverPage }: { readonly isOverPage: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const close = () => {
    setIsOpen(false);
  };
  const { menu, closeOnEscape } = useSidebar({ isShut: !isOpen, isOverPage, close });
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
        }}
      >
        More
      </button>
      <div ref={menu} role="menu" tabIndex={-1} onKeyDown={closeOnEscape}>
        {isOpen ? 'Open' : 'Shut'}
      </div>
    </>
  );
}

describe('useSidebar', () => {
  it('takes the focus in over the page, and gives it back on Escape', async () => {
    const user = userEvent.setup();
    render(<Menu isOverPage />);
    await user.click(button('More'));
    expect(screen.getByRole('menu')).toHaveFocus();
    await user.keyboard('a');
    expect(screen.getByRole('menu')).toHaveTextContent('Open');
    await user.keyboard('{Escape}');
    expect(screen.getByRole('menu')).toHaveTextContent('Shut');
    expect(button('More')).toHaveFocus();
  });

  it('closes even when nothing had the focus before it', () => {
    render(<Menu isOverPage />);
    const nothing = vi.spyOn(document, 'activeElement', 'get').mockReturnValue(null);
    fireEvent.click(button('More'));
    nothing.mockRestore();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.getByRole('menu')).toHaveTextContent('Shut');
  });

  it('stays out of the way beside the page', async () => {
    render(<Menu isOverPage={false} />);
    await userEvent.click(button('More'));
    expect(button('More')).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.getByRole('menu')).toHaveTextContent('Open');
  });
});

function Page({ path, children }: { readonly path: string; readonly children?: React.ReactNode }) {
  useTitleFocus(path);
  return (
    <>
      <button type="button">Menu</button>
      <main id="main" tabIndex={-1}>
        <h1 tabIndex={-1}>{path}</h1>
        {children}
      </main>
    </>
  );
}

describe('useTitleFocus', () => {
  it('goes to the title of a page as it’s reached, not on arriving or between months', () => {
    const { rerender } = render(<Page path="/budget/2026-12" />);
    expect(document.body).toHaveFocus();
    rerender(<Page path="/budget/2027-01" />);
    expect(document.body).toHaveFocus();
    rerender(<Page path="/transactions" />);
    expect(screen.getByRole('heading', { name: '/transactions' })).toHaveFocus();
  });

  it('leaves the focus on something the page put it on', () => {
    const { rerender } = render(<Page path="/transactions" />);
    rerender(
      <Page path="/payees">
        <input aria-label="Tags" autoFocus />
      </Page>,
    );
    expect(screen.getByLabelText('Tags')).toHaveFocus();
  });
});

describe('the link past the menu', () => {
  it('goes to the page itself', async () => {
    render(
      <>
        <SkipLink />
        <Page path="/" />
      </>,
    );
    const user = userEvent.setup();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveFocus();
    const focus = vi.spyOn(screen.getByRole('main'), 'focus');
    await user.keyboard('{Enter}');
    expect(screen.getByRole('main')).toHaveFocus();
    expect(focus.mock.calls).toEqual([[{ preventScroll: true }]]);
  });
});

const skipLink = () => screen.getByRole('link', { name: 'Skip to content' });
const isShown = () => skipLink().className.includes('skipLinkShown');

describe('showing the link past the menu', () => {
  it('waits for the Tab key, however the link came to have the focus', () => {
    render(<SkipLink />);
    act(() => {
      skipLink().focus();
    });
    expect(isShown()).toBe(false);
    fireEvent.keyUp(skipLink(), { key: 'Tab', metaKey: true });
    fireEvent.keyDown(skipLink(), { key: 'a' });
    expect(isShown()).toBe(false);
    fireEvent.keyUp(skipLink(), { key: 'Tab' });
    expect(isShown()).toBe(true);
  });

  it('stops when the mouse is used, or the window is left', () => {
    render(<SkipLink />);
    fireEvent.keyDown(document.body, { key: 'Tab' });
    expect(isShown()).toBe(true);
    fireEvent.pointerDown(document.body);
    expect(isShown()).toBe(false);
    fireEvent.keyDown(document.body, { key: 'Tab' });
    act(() => {
      dispatchEvent(new Event('blur'));
    });
    expect(isShown()).toBe(false);
  });
});

describe('useAnnouncer', () => {
  it('says each thing announced, even the same thing twice', () => {
    const { result } = renderHook(useAnnouncer);
    act(() => {
      announce('Saved');
    });
    expect(result.current.spoken).toBe('Saved');
    act(() => {
      announce('Saved');
    });
    expect(result.current.spoken).toBe(`Saved${NO_BREAK_SPACE}`);
  });
});

const spoken = () => screen.getByTestId('announcer').textContent;

describe('useAnnounced', () => {
  it('announces what changes once it settles, but not what was there or an empty text', () => {
    vi.useFakeTimers();
    render(<Announcer />);
    const before = spoken();
    const { rerender } = renderHook(useAnnounced, { initialProps: '1 found' });
    const settle = (text: string) => {
      rerender(text);
      act(() => {
        vi.advanceTimersByTime(400);
      });
    };
    settle('1 found');
    expect(spoken()).toBe(before);
    rerender('2 found');
    settle('3 found');
    expect(spoken()).toBe('3 found');
    settle('');
    expect(spoken()).toBe('3 found');
    vi.useRealTimers();
  });
});

const described = (value: unknown, describedBy?: string) => {
  const { describedBy: ids, getIdOf: idOf } = renderHook(() => useChoiceList({ value, describedBy })).result.current;
  return { ids: ids?.split(' '), idOf };
};

describe('useChoiceList', () => {
  it('describes the list by what’s chosen, then by its notes', () => {
    expect(described(undefined).ids).toBeUndefined();
    expect(described(undefined, 'note').ids).toEqual(['note']);
    const one = described('a', 'note');
    expect(one.ids).toEqual([one.idOf('a'), 'note']);
    const two = described(['a', 'b']);
    expect(two.ids).toEqual([two.idOf('a'), two.idOf('b')]);
  });
});

function Form({ problem }: { readonly problem: string | undefined }) {
  const { show, isRight } = useProblems({ amount: problem });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        isRight();
      }}
    >
      <input aria-label="Name" />
      <input aria-label="Amount" aria-invalid={show(problem) !== undefined} />
      <button type="submit">Save</button>
    </form>
  );
}

describe('useProblems', () => {
  it('goes to the first problem each time saving finds one', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Form problem="Give an amount" />);
    expect(document.body).toHaveFocus();
    await user.click(button('Save'));
    expect(screen.getByLabelText('Amount')).toHaveFocus();
    await user.click(button('Save'));
    expect(screen.getByLabelText('Amount')).toHaveFocus();
    rerender(<Form problem={undefined} />);
    await user.click(button('Save'));
    expect(button('Save')).toHaveFocus();
  });
});
