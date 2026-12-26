import { MoreOutlined } from '@ant-design/icons';
import { Button, Flex, Popover } from 'antd';
import type { ReactNode } from 'react';
import { SwitchField } from '#src/components/SwitchField.tsx';
import { ColumnChoices } from '#src/components/TransactionTable/ColumnChoices.tsx';
import type { useTransactionsPage } from './useTransactionsPage.ts';

interface ListOptionsProperties extends Pick<
  ReturnType<typeof useTransactionsPage>,
  'canCollapse' | 'collapse' | 'setCollapse' | 'context' | 'columnChoice'
> {
  readonly children: ReactNode;
}

export function ListOptions({ canCollapse, collapse, setCollapse, context, columnChoice, children }: Readonly<ListOptionsProperties>) {
  const options = (
    <Flex vertical gap={16} style={{ maxWidth: 280 }}>
      <SwitchField
        label="Collapse transfers"
        description={canCollapse ? undefined : 'Only when sorted by date, with no search.'}
        checked={canCollapse && collapse}
        disabled={!canCollapse}
        onChange={setCollapse}
      />
      {children}
      {context.layout === 'table' && <ColumnChoices {...columnChoice} />}
    </Flex>
  );
  return (
    <Popover trigger="click" placement="bottomLeft" content={options}>
      <Button type="text" aria-label="List options" icon={<MoreOutlined aria-hidden />} style={{ color: 'inherit' }} />
    </Popover>
  );
}
