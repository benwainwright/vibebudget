import { render, renderHook, screen, act, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ButtonWithPopover } from '#src/components/core/ButtonWithPopover/ButtonWithPopover.tsx';
import { useButtonWithPopover } from '#src/components/core/ButtonWithPopover/useButtonWithPopover.ts';

describe('useButtonWithPopover', () => {
  it('needs its popover only once it is used', () => {
    const { result } = renderHook(useButtonWithPopover);
    expect(result.current).toMatchObject({ isUsed: false, isOpen: false });
    act(() => {
      result.current.use();
    });
    expect(result.current).toMatchObject({ isUsed: true, isOpen: true });
  });

  it('opens on the first press, takes the focus in, and gives it back on Escape', async () => {
    const user = userEvent.setup();
    render(
      <ButtonWithPopover opens={{ label: 'Why it’s overspent', content: 'Because' }}>
        Overspent
      </ButtonWithPopover>,
    );
    const button = () => screen.getByRole('button', { name: 'Overspent' });
    expect(button()).toHaveAttribute('aria-expanded', 'false');
    await user.click(button());
    const panel = await screen.findByRole('dialog', { name: 'Why it’s overspent' });
    expect(button()).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => {
      expect(panel).toHaveFocus();
    });
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(button()).toHaveFocus();
    });
    expect(button()).toHaveAttribute('aria-expanded', 'false');
  });
});
