import { addPeriod, toDecimalString, type Frequency } from '@budget/core';
import { useState } from 'react';
import type { RecurringInput } from './recurring-input.ts';

const getDirectionOf = (amount: number | null) => (amount !== null && amount > 0 ? 'inflow' : 'outflow');

const getAmountTextOf = (amount: number | null) => (amount === null ? '' : toDecimalString(Math.abs(amount)));

export function useRecurringFields(start: RecurringInput) {
  const [name, setName] = useState(start.name);
  const [frequency, setFrequency] = useState<Frequency>(start.frequency);
  const [categoryId, setCategoryId] = useState<string | null>(start.categoryId);
  const [query, setQuery] = useState(start.query);
  const [anchorDate, setAnchorDate] = useState(start.anchorDate ?? '');
  const [nextText, setNextText] = useState<string | null>(start.nextDate);
  const [direction, setDirection] = useState<'outflow' | 'inflow'>(getDirectionOf(start.amount));
  const [amountText, setAmountText] = useState(getAmountTextOf(start.amount));
  const [isSalary, setIsSalary] = useState(start.isSalary);
  const followsOn = frequency !== 'once' && anchorDate ? addPeriod(anchorDate, frequency) : '';
  const nextShown = frequency === 'once' ? '' : (nextText ?? followsOn);
  const schedule = { name, setName, frequency, setFrequency, categoryId, setCategoryId, query, setQuery, anchorDate, setAnchorDate };
  const entered = [name, frequency, categoryId, query, anchorDate, nextText, direction, amountText, isSalary];
  return {
    ...schedule,
    entered,
    setNextText,
    followsOn,
    nextShown,
    direction,
    setDirection,
    amountText,
    setAmountText,
    isSalary,
    setIsSalary,
  };
}
