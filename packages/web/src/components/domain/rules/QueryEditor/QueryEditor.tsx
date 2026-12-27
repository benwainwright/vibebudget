import { Subtitle } from '#src/components/core/Subtitle.tsx';
import { Flex } from 'antd';
import { HowThisWorks } from '#src/components/core/HowThisWorks/HowThisWorks.tsx';
import { QueryInput } from '#src/components/domain/rules/QueryInput/QueryInput.tsx';
import { MatchPreview } from '#src/components/domain/rules/MatchPreview/MatchPreview.tsx';
import { useQueryEditor } from './useQueryEditor.ts';

export interface QueryEditorProperties {
  readonly value: string;
  readonly onChange: (query: string) => void;
  readonly error?: string | undefined;
  readonly rule?: boolean;
}

export function QueryEditor({ value, onChange, error, rule = false }: QueryEditorProperties) {
  const { valuesFor, matched } = useQueryEditor({ value, rule });
  return (
    <Flex vertical gap={8}>
      <Subtitle>{rule ? 'What it does' : 'Matches'}</Subtitle>
      <HowThisWorks>
        {rule
          ? 'set category, payee, memo or transfer (to make it a transfer to an account), joined with and; then where, and the transactions it applies to, as you’d search for them.'
          : 'The same as searching transactions: fields such as payee, amount and category, joined with and, or and not. For a schedule that starts or stops, add date >= or date <= its first or last day.'}{' '}
        “~~” roughly matches, ignoring case, spaces and punctuation and allowing a typo or two.
        Press a suggestion to use it.
      </HowThisWorks>
      <QueryInput
        label={rule ? 'Rule' : 'Query'}
        placeholder={
          rule
            ? 'e.g. set category = Groceries where payee ~~ tesco'
            : 'e.g. payee ~~ tesco and amount < 30'
        }
        value={value}
        onChange={onChange}
        valuesFor={valuesFor}
        rule={rule}
        error={error}
      />
      <MatchPreview query={matched} />
    </Flex>
  );
}
