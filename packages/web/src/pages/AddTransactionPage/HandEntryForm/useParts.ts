import { toDecimalString, type Minor } from '@budget/core';
import { useState } from 'react';
import type { Pairing, Part } from './types.ts';

const FEWEST_PARTS = 2;

const emptyPart = (): Part => ({ categoryId: null, amount: '', payee: '' });

const partsOf = ({ typed }: Pairing): Part[] =>
  typed.splits.map(({ categoryId, amount, payee }) => ({ categoryId, amount: toDecimalString(Math.abs(amount)), payee }));

interface PartsInput {
  pairing: Pairing | undefined;
  categoryId: string | null;
  total: Minor | null;
}

export function useParts({ pairing, categoryId, total }: PartsInput) {
  const [parts, setParts] = useState<Part[]>(pairing ? partsOf(pairing) : []);
  const isSplitting = parts.length > 0;
  const addPart = () => {
    const first = { categoryId, amount: total === null ? '' : toDecimalString(total), payee: '' };
    setParts([...(isSplitting ? parts : [first]), emptyPart()]);
  };
  const removePart = (index: number) => {
    setParts(parts.length <= FEWEST_PARTS ? [] : parts.filter((_item, at) => at !== index));
  };
  const changePart = (index: number, change: Partial<Part>) => {
    setParts(parts.map((part, at) => (at === index ? { ...part, ...change } : part)));
  };
  return { parts, isSplitting, addPart, removePart, changePart };
}
