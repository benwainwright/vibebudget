import { render, renderHook, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ButtonWithPopover } from '#src/components/ButtonWithPopover/ButtonWithPopover.tsx';
import { useButtonWithPopover } from '#src/components/ButtonWithPopover/useButtonWithPopover.ts';

describe('useButtonWithPopover', () => {
  it('needs its popover only once it is used', () => {
    const { result } = renderHook(useButtonWithPopover);
    expect(result.current.isUsed).toBe(false);
    act(() => {
      result.current.use();
    });
    expect(result.current.isUsed).toBe(true);
    result.current.focusOn(null);
  });

  it('opens on the first press and keeps the focus on the button', async () => {
    render(<ButtonWithPopover opens={{ content: 'Why' }}>Overspent</ButtonWithPopover>);
    expect(screen.queryByText('Why')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Overspent' }));
    expect(await screen.findByText('Why')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Overspent' })).toHaveFocus();
  });
});
