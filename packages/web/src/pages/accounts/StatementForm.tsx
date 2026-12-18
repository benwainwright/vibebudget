import type { Account, StatementFill } from '@budget/core';
import { Alert, Button, Flex, Typography } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { client, unwrap } from '../../api.ts';
import { money } from '../../format.ts';
import { notifyError } from '../../notify.ts';
import { Field, Muted } from '../../ui.tsx';
import { packFile } from '../DataPage.tsx';

/** What filling the gaps did, in words. */
export function fillSummary(fill: StatementFill, currency: string): string[] {
  return [
    fill.added === 0
      ? 'Nothing was missing.'
      : `Added ${fill.added} transaction${fill.added === 1 ? '' : 's'} the app didn’t have, coming to ${money(fill.addedTotal, currency)}.`,
    ...(fill.startingBalanceChange === 0
      ? []
      : [`Changed the starting balance by ${money(fill.startingBalanceChange, currency)}, so the balance still matches the bank’s.`]),
    `The balance is now ${money(fill.balance, currency)}.`,
    ...(fill.deleted > 0 ? [`Left out ${fill.deleted} you’d deleted.`] : []),
    ...(fill.potMoves > 0
      ? [`Left out ${fill.potMoves} move${fill.potMoves === 1 ? '' : 's'} to and from pots from before the app kept them.`]
      : []),
  ];
}

/** Adds what's in a Monzo export of the account and not in the app. */
export function StatementForm({ account, onDone }: { account: Account; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const fill = useMutation({
    mutationFn: async (chosen: File) => {
      const { body, type } = await packFile(chosen);
      return unwrap(
        client.accounts[':id'].statement.$post({ param: { id: account.id } }, { init: { body, headers: { 'content-type': type } } }),
      );
    },
    onSuccess: () => queryClient.invalidateQueries(),
    onError: notifyError,
  });

  if (fill.data) {
    return (
      <Flex vertical gap={12} align="flex-start">
        <Alert
          type="success"
          title="Done"
          description={
            <ul style={{ margin: 0, paddingLeft: 20 }} data-testid="statement-result">
              {fillSummary(fill.data, account.currency).map((sentence) => (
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
  return (
    <Flex vertical gap={12} align="flex-start">
      <Typography.Text>
        Adds any transaction in the export that the app doesn’t have, such as card payments the bank never marked as settled. Rules and
        payee memory choose their categories, as when syncing. The starting balance then changes so the balance still matches the bank’s.
      </Typography.Text>
      <Muted small>
        Ones you deleted stay deleted, and moves to and from pots are left out. In the Monzo app, export the account’s transactions as a CSV
        file.
      </Muted>
      <Field label="Monzo export" description="Choose the .csv file">
        {(id) => (
          <input
            id={id}
            type="file"
            accept="text/csv,.csv"
            onChange={(event) => setFile((event.currentTarget.files as FileList).item(0))}
          />
        )}
      </Field>
      <Button type="primary" disabled={file === null} loading={fill.isPending} onClick={() => fill.mutate(file as File)}>
        Add what’s missing
      </Button>
    </Flex>
  );
}
