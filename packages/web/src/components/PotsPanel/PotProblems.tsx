import type { PotStatus } from '#src/components/PotSelect/PotSelect.tsx';
import type { PotSettings } from '@budget/core';
import { Alert } from 'antd';

interface PotProblemsProperties {
  readonly data: PotStatus;
  readonly settings: PotSettings;
}

export function PotProblems({ data, settings }: PotProblemsProperties) {
  return (
    <>
      {data.error && <Alert type="error" title="Couldn’t read your pots from Monzo" description={data.error} />}
      {!data.error && data.pots.length === 0 && (
        <Alert
          type="warning"
          title={`Monzo didn’t return any pots for ${data.accounts.find((account) => account.id === settings.accountId)?.name ?? 'this account'}.`}
        />
      )}
    </>
  );
}
