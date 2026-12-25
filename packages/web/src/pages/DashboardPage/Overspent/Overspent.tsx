import { useBudget } from '../../../queries/use-queries.ts';
import { currentMonth } from '@budget/core';
import { show } from '../show.tsx';
import { Alert, Flex, Typography } from 'antd';
import { WarningTwoTone } from '@ant-design/icons';
import { money } from '../../../lib/format.ts';
import { PanelLink } from '../../../components/PanelLink/PanelLink.tsx';

export function Overspent() {
  const budget = useBudget(currentMonth());
  if (budget.error) return show(<Alert type="error" title={budget.error.message} />);
  if (!budget.data) return null;
  const over = budget.data.groups.flatMap((group) => group.categories).filter((line) => line.available < 0);
  if (over.length === 0) return null;
  return show(
    <Flex vertical gap={8} data-testid="overspent">
      {over.map((line) => (
        <Flex key={line.id} justify="space-between" gap={8} align="center">
          <Flex gap={6} align="center">
            <WarningTwoTone aria-hidden twoToneColor="#ff4d4f" />
            <Typography.Text>{line.name}</Typography.Text>
          </Flex>
          <Flex gap={12} align="center">
            <Typography.Text type="danger">{money(-line.available)} over</Typography.Text>
            <PanelLink to={`/cover/${line.id}`} aria-label={`Cover ${line.name}`}>
              Cover
            </PanelLink>
          </Flex>
        </Flex>
      ))}
    </Flex>,
  );
}
