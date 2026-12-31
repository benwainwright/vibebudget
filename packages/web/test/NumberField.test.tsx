import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'bun:test';
import { NumberField } from '#src/components/core/NumberField/NumberField.tsx';

describe('NumberField', () => {
  it('leaves an amount as it’s typed when its save shows between two digits, and tidies it when left', () => {
    const typed: number[] = [];
    const amount = (value: number) => (
      <NumberField
        label="Amount"
        precision={2}
        value={value}
        onChange={(next) => {
          typed.push(next);
        }}
      />
    );
    const { rerender } = render(amount(100));
    const input = screen.getByLabelText('Amount');
    const press = (key: string, value: string) => {
      fireEvent.keyDown(input, { key });
      fireEvent.change(input, { target: { value } });
      fireEvent.keyUp(input, { key });
    };
    expect(input).toHaveValue('100.00');
    fireEvent.focus(input);
    press('5', '5');
    rerender(amount(5));
    expect(input).toHaveValue('5');
    press('0', '50');
    rerender(amount(50));
    expect(typed).toEqual([5, 50]);
    fireEvent.blur(input);
    expect(input).toHaveValue('50.00');
  });
});
