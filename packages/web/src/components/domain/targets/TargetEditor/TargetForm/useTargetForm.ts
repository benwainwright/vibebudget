import { useProblems } from '#src/lib/useProblems.ts';
import { isShortTarget } from '@budget/core';
import type { SubmitEvent } from 'react';
import { parseMoneyInput } from '#src/lib/money-input.ts';
import { modeOptions } from './mode-options.ts';
import { readTarget } from './read-target.ts';
import type { TargetFormProperties } from './TargetForm.tsx';
import { useTargetFields } from './useTargetFields.ts';

export function useTargetForm({
  month,
  rule,
  onSave,
}: Pick<TargetFormProperties, 'month' | 'rule' | 'onSave'>) {
  const fields = useTargetFields(rule, month);
  const { kind, text } = fields;
  const { target, problems: found } = readTarget(fields, month);
  const { problems, show, isRight } = useProblems(found);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (isRight()) {
      onSave(target);
    }
  };
  const isShort =
    kind === 'weekly' || kind === 'monthly' || (kind === 'custom' && isShortTarget(fields));
  return {
    ...fields,
    isShort,
    problems,
    show,
    modes: modeOptions(kind, parseMoneyInput(text)),
    submit,
  };
}
