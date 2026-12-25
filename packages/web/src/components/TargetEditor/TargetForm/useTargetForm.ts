import { isShortTarget } from '@budget/core';
import { useState, type SubmitEvent } from 'react';
import { parseMoneyInput } from '../../../lib/money-input.ts';
import { modeOptions } from './mode-options.ts';
import { readTarget } from './read-target.ts';
import type { TargetFormProperties } from './TargetForm.tsx';
import { useTargetFields } from './useTargetFields.ts';

export function useTargetForm({ month, rule, onSave }: Pick<TargetFormProperties, 'month' | 'rule' | 'onSave'>) {
  const fields = useTargetFields(rule, month);
  const { kind, text } = fields;
  const [problem, setProblem] = useState<string | null>(null);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const read = readTarget(fields, month);
    if ('problem' in read) {
      setProblem(read.problem);
    } else {
      onSave(read.target);
    }
  };
  const isShort = kind === 'weekly' || kind === 'monthly' || (kind === 'custom' && isShortTarget(fields));
  return { ...fields, isShort, problem, setProblem, modes: modeOptions(kind, parseMoneyInput(text)), submit };
}
