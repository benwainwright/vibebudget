import { describe, expect, it, vi } from 'vitest';
import { CUSTOM, presetPicker } from '../src/lib/custom-choice.ts';

describe('picking from presets and “your own dates”', () => {
  it('passes a preset on, but not the entry that stands for your own dates', () => {
    const pick = vi.fn();
    const choose = presetPicker<'week'>(pick);
    choose(CUSTOM);
    expect(pick).not.toHaveBeenCalled();
    choose('week');
    expect(pick).toHaveBeenCalledExactlyOnceWith('week');
  });
});
