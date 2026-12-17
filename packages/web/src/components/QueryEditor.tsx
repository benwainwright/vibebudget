import { Flex, Typography } from 'antd';
import { useQueryValues } from '../queryValues.ts';
import { Muted } from '../ui.tsx';
import { MatchPreview } from './MatchPreview.tsx';
import { QueryInput } from './QueryInput.tsx';

/** The query a rule or schedule matches transactions with, and a preview of what it matches. */
export function QueryEditor({ value, onChange }: { value: string; onChange: (query: string) => void }) {
  const valuesFor = useQueryValues();
  return (
    <Flex vertical gap={8}>
      <Typography.Text strong>Matches</Typography.Text>
      <Muted small>
        The same as searching transactions: fields such as payee, amount and category, joined with and, or and not. “~~” roughly matches,
        ignoring case, spaces and punctuation and allowing a typo or two.
      </Muted>
      <QueryInput label="Query" placeholder="e.g. payee ~~ tesco and amount < 30" value={value} onChange={onChange} valuesFor={valuesFor} />
      <MatchPreview query={value} />
    </Flex>
  );
}
