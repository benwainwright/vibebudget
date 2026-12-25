import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { NumberField } from '../src/ui.tsx';

describe('NumberField', () => {
  it('leaves an amount as it’s typed when its save shows between two digits, and tidies it when left', () => {
    let saved: (value: number) => void = () => undefined;
    const typed: number[] = [];
    function Amount() {
      const [value, setValue] = useState(100);
      saved = setValue;
      return <NumberField label="Amount" precision={2} value={value} onChange={(next) => typed.push(next)} />;
    }
    render(<Amount />);
    const input = screen.getByLabelText('Amount');
    const press = (key: string, value: string) => {
      fireEvent.keyDown(input, { key });
      fireEvent.change(input, { target: { value } });
      fireEvent.keyUp(input, { key });
    };
    expect(input).toHaveValue('100.00');
    fireEvent.focus(input);
    press('5', '5');
    // Its save shows once the key is up, before the next.
    act(() => {
      saved(5);
    });
    expect(input).toHaveValue('5');
    press('0', '50');
    act(() => {
      saved(50);
    });
    expect(typed).toEqual([5, 50]);
    fireEvent.blur(input);
    expect(input).toHaveValue('50.00');
  });
});
