import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DragHandle, movedBy, reordered, SortableItem, SortableList, SortableRow } from '../src/components/Sortable.tsx';

describe('sortable lists', () => {
  it('works out where a dragged item lands', () => {
    const order = ['a', 'b', 'c'] as const;
    expect(reordered(order, { active: { id: 'c' }, over: { id: 'a' } } as never)).toEqual(['c', 'a', 'b']);
    expect(reordered(order, { active: { id: 'c' }, over: { id: 'c' } } as never)).toEqual([...order]);
    expect(reordered(order, { active: { id: 'c' }, over: null } as never)).toEqual([...order]);
  });

  it('moves an item a place, but not past either end', () => {
    expect(movedBy(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(movedBy(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
    expect(movedBy(['a', 'b', 'c'], 'a', -1)).toBeNull();
    expect(movedBy(['a', 'b', 'c'], 'c', 1)).toBeNull();
  });

  it('moves items with the arrow keys on their handles', async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn();
    render(
      <SortableList ids={['a', 'b']} onReorder={onReorder}>
        <SortableItem id="a">
          <DragHandle name="A" />
        </SortableItem>
        <table>
          <tbody>
            <SortableRow data-row-key="b">
              <td>
                <DragHandle name="B" />
              </td>
            </SortableRow>
          </tbody>
        </table>
      </SortableList>,
    );
    screen.getByRole('button', { name: 'Move A' }).focus();
    await user.keyboard('{ArrowUp}{Enter}');
    expect(onReorder).not.toHaveBeenCalled();
    await user.keyboard('{ArrowDown}');
    expect(onReorder).toHaveBeenLastCalledWith(['b', 'a']);
    screen.getByRole('button', { name: 'Move B' }).focus();
    await user.keyboard('{ArrowUp}');
    expect(onReorder).toHaveBeenLastCalledWith(['b', 'a']);
  });

  it('leaves a disabled handle alone', () => {
    render(
      <SortableList ids={['a']} onReorder={() => undefined}>
        <SortableItem id="a" disabled>
          <DragHandle name="A" disabled />
        </SortableItem>
        <table>
          <tbody>
            <SortableRow>
              <td />
            </SortableRow>
          </tbody>
        </table>
      </SortableList>,
    );
    expect(screen.getByRole('button', { name: 'Move A' })).toBeDisabled();
  });
});
