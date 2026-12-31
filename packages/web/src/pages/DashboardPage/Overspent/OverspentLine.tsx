import { WarningTwoTone } from '@ant-design/icons';
import type { BudgetCategoryLine } from '@budget/core';
import { Flex, Typography } from 'antd';
import { PanelLink } from '#src/components/core/PanelLink.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';

interface OverspentLineProperties {
  readonly line: BudgetCategoryLine;
}

export function OverspentLine({ line }: OverspentLineProperties) {
  return (
    <Flex component="li" justify="space-between" gap={8} align="center">
      <Flex gap={6} align="center">
        <WarningTwoTone aria-hidden twoToneColor="#ff4d4f" />
        <Typography.Text>{line.name}</Typography.Text>
      </Flex>
      <Flex gap={12} align="center">
        <Typography.Text type="danger">{formatMoneyAmount(-line.available)} overspent</Typography.Text>
        <PanelLink to={`/cover/${line.id}`} aria-label={`Cover ${line.name}`}>
          Cover
        </PanelLink>
      </Flex>
    </Flex>
  );
}
