import { buildOpensPopUp } from '#src/components/core/PopUp/opens-pop-up.ts';
import { MoreOutlined } from '@ant-design/icons';
import { Button, Flex } from 'antd';
import type { ReactNode } from 'react';
import { PopUp } from '#src/components/core/PopUp/PopUp.tsx';
import { usePopUpOpener } from '#src/components/core/PopUp/usePopUpOpener.ts';
import { SwitchField } from '#src/components/core/SwitchField.tsx';
import { ColumnChoices } from '#src/components/domain/transactions/TransactionTable/ColumnChoices.tsx';
import type { useTransactionsPage } from './useTransactionsPage.ts';

interface ListOptionsProperties extends Pick<
  ReturnType<typeof useTransactionsPage>,
  'canCollapse' | 'collapse' | 'setCollapse' | 'context' | 'columnChoice'
> {
  readonly children: ReactNode;
}

export function ListOptions({ canCollapse, collapse, setCollapse, context, columnChoice, children }: Readonly<ListOptionsProperties>) {
  const { opener, isOpen, setIsOpen } = usePopUpOpener();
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
    <PopUp label="List options" placement="bottomLeft" content={options} isOpen={isOpen} setIsOpen={setIsOpen} opener={opener}>
      <Button
        ref={opener}
        type="text"
        aria-label="List options"
        {...buildOpensPopUp(isOpen)}
        icon={<MoreOutlined aria-hidden />}
        style={{ color: 'inherit' }}
      />
    </PopUp>
  );
}
