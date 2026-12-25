import type { PayeeSummary } from '@budget/core';
import { Flex, Typography, Tag } from 'antd';

interface PayeeNameCellProperties {
  readonly payee: PayeeSummary;
}

export function PayeeNameCell({ payee }: PayeeNameCellProperties) {
  return (
    <Flex gap={8} align="center">
      <Typography.Text>{payee.name}</Typography.Text>
      {payee.renamedFrom > 0 && (
        <Tag color="purple">{payee.renamedFrom === 1 ? 'A rule renames' : `${String(payee.renamedFrom)} rules rename`} to this</Tag>
      )}
    </Flex>
  );
}
