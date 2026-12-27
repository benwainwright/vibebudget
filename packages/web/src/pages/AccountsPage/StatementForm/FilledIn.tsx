import type { StatementFill } from '@budget/core';
import { Flex, Button } from 'antd';
import { Notice } from '#src/components/core/Notice.tsx';
import { fillSummary } from './fill-summary.ts';
import type { StatementFormProperties } from './StatementForm.tsx';

interface FilledInProperties extends Pick<StatementFormProperties, 'account' | 'onDone'> {
  readonly filled: StatementFill;
}

export function FilledIn({ account, onDone, filled }: FilledInProperties) {
  return (
    <Flex vertical gap={12} align="flex-start">
      <Notice
        kind="news"
        type="success"
        title="Done"
        description={
          <ul style={{ margin: 0, paddingLeft: 20 }} data-testid="statement-result">
            {fillSummary(filled, account.currency).map((sentence) => (
              <li key={sentence}>{sentence}</li>
            ))}
          </ul>
        }
      />
      <Button type="primary" onClick={onDone}>
        OK
      </Button>
    </Flex>
  );
}
