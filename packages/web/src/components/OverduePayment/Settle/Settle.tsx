import { Loading } from '../../Loading/Loading.tsx';
import { SettleOptions } from './SettleOptions/SettleOptions.tsx';

import { DueNote } from './DueNote/DueNote.tsx';
import { type ScheduledPayment } from '@budget/core';

import { Flex, Button, Alert } from 'antd';

import { Muted } from '../../Muted/Muted.tsx';
import { useSettle } from './useSettle.ts';

export interface SettleProperties {
  readonly payment: ScheduledPayment;
  readonly onDone: () => void;
}

export function Settle({ payment, onDone }: SettleProperties) {
  const { search, setSearch, options, accountName, choose, found } = useSettle({ payment, onDone });

  return (
    <Flex vertical gap={16}>
      <DueNote payment={payment} />
      <Button
        onClick={() => {
          choose(null);
        }}
      >
        Dismiss, it isn’t coming
      </Button>
      {options.error && <Alert type="error" title={options.error.message} />}
      {options.isPending && <Loading />}
      {options.data?.length === 0 && <Muted>No transaction since a month before it was due could be it.</Muted>}
      <SettleOptions options={options} search={search} setSearch={setSearch} found={found} choose={choose} accountName={accountName} />
    </Flex>
  );
}
