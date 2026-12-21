import { parseRuleStatement } from '@budget/core';
import { Flex, Typography } from 'antd';
import { useQueryValues } from '../queryValues.ts';
import { Muted } from '../ui.tsx';
import { MatchPreview } from './MatchPreview.tsx';
import { QueryInput } from './QueryInput.tsx';

/**
 * The query a schedule matches transactions with, or a rule's `set … where
 * …`, and a preview of what it matches.
 */
export function QueryEditor({ value, onChange, rule = false }: { value: string; onChange: (query: string) => void; rule?: boolean }) {
  const valuesFor = useQueryValues([], { rule });
  const statement = rule ? parseRuleStatement(value) : null;
  return (
    <Flex vertical gap={8}>
      <Typography.Text strong>{rule ? 'What it does' : 'Matches'}</Typography.Text>
      <Muted small>
        {rule
          ? 'set category, payee, memo or transfer (to make it a transfer to an account), joined with and; then where, and the transactions it applies to, as you’d search for them.'
          : 'The same as searching transactions: fields such as payee, amount and category, joined with and, or and not. For a schedule that starts or stops, add date >= or date <= its first or last day.'}{' '}
        “~~” roughly matches, ignoring case, spaces and punctuation and allowing a typo or two. Tab takes a suggestion.
      </Muted>
      <QueryInput
        label={rule ? 'Rule' : 'Query'}
        placeholder={rule ? 'e.g. set category = Groceries where payee ~~ tesco' : 'e.g. payee ~~ tesco and amount < 30'}
        value={value}
        onChange={onChange}
        valuesFor={valuesFor}
        rule={rule}
      />
      <MatchPreview query={statement ? (statement.ok ? statement.statement.where : '') : value} />
    </Flex>
  );
}
