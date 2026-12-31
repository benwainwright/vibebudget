import { WarningTwoTone } from '@ant-design/icons';
import { Flex, Typography } from 'antd';
import { PanelLink } from '#src/components/core/PanelLink.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';
import type { BillRiskProperties } from './BillRisk.tsx';

export function RiskHeading({ risk }: BillRiskProperties) {
  return (
    <Flex justify="space-between" gap={8}>
      <Flex gap={6} align="center">
        <WarningTwoTone aria-hidden twoToneColor="#fa8c16" />
        <Typography.Text strong>{risk.name}</Typography.Text>
      </Flex>
      <Flex gap={12} align="center">
        <Typography.Text type="warning">{formatMoneyAmount(risk.short)} short</Typography.Text>
        <PanelLink to={`/cover/${risk.categoryId}`} aria-label={`Cover ${risk.name}`}>
          Cover
        </PanelLink>
      </Flex>
    </Flex>
  );
}
