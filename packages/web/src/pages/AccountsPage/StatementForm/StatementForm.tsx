import { required } from '@budget/core';
import { PotMovesChoice } from './PotMovesChoice.tsx';
import { ExportField } from './ExportField.tsx';
import { FilledIn } from './FilledIn.tsx';
import { useStatementForm } from './useStatementForm.ts';
import type { Account } from '@budget/core';

import { Flex, Button, Typography } from 'antd';

import { Muted } from '#src/components/Muted.tsx';

export interface StatementFormProperties {
  readonly account: Account;
  readonly onDone: () => void;
}

export function StatementForm({ account, onDone }: StatementFormProperties) {
  const { file, setFile, potMoves, setPotMoves, fill } = useStatementForm({ account });

  if (fill.data) {
    return <FilledIn account={account} onDone={onDone} filled={fill.data} />;
  }
  return (
    <Flex vertical gap={12} align="flex-start">
      <Typography.Text>
        Adds any transaction in the export that the app doesn’t have, such as card payments the bank never marked as settled. Rules and
        payee memory choose their categories, as when syncing. The starting balance then changes so the balance still matches the bank’s.
      </Typography.Text>
      <Muted small>Ones you deleted stay deleted. In the Monzo app, export the account’s transactions as a CSV file.</Muted>
      <ExportField setFile={setFile} />
      <PotMovesChoice potMoves={potMoves} setPotMoves={setPotMoves} />
      <Button
        type="primary"
        disabled={file === null}
        loading={fill.isPending}
        onClick={() => {
          fill.mutate(required(file));
        }}
      >
        Add what’s missing
      </Button>
    </Flex>
  );
}
