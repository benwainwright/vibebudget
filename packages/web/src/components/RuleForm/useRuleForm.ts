import { hasText } from '@budget/core';
import { useState, type SubmitEvent } from 'react';
import { statementOf } from '#src/lib/rule-statements.ts';
import { notifyError } from '#src/notify/notify.ts';
import { useAccounts, useCategories } from '#src/queries/use-queries.ts';
import { readRule } from './read-rule.ts';
import type { RuleFormProperties } from './RuleForm.tsx';
import { startOf } from './start-of.ts';
import { useSaveRule } from './useSaveRule.ts';

export function useRuleForm({ rule, initial, onDone }: RuleFormProperties) {
  const { data: accounts = [] } = useAccounts();
  const categories = useCategories().data?.categories ?? [];
  const start = startOf(rule, initial);
  const [name, setName] = useState(start.name);
  const [statement, setStatement] = useState(() => (start.action ? statementOf({ rule: start.action, categories, accounts }) : ''));
  const [enabled, setEnabled] = useState(start.enabled);
  const [overwrite, setOverwrite] = useState(false);
  const save = useSaveRule(rule);
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { fields, problem } = readRule({ name, statement, enabled, categories, accounts, was: start.action });
    if (hasText(problem)) {
      notifyError(new Error(problem));
      return;
    }
    const isApplied = event.nativeEvent.submitter?.getAttribute('value') === 'apply';
    save.mutate({ fields, isApplied, isOverwriting: overwrite });
    onDone();
  };
  return { name, setName, statement, setStatement, enabled, setEnabled, overwrite, setOverwrite, submit };
}
