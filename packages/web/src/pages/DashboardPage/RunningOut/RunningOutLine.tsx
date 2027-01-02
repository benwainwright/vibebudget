import { WarningTwoTone } from '@ant-design/icons';
import type { CategoryPace, Month } from '@budget/core';
import { Flex, Typography } from 'antd';
import { Link } from 'react-router';
import { Muted } from '#src/components/core/Muted.tsx';
import { PanelLink } from '#src/components/core/PanelLink.tsx';
import { getCategoryMonthLink } from '#src/lib/search-link.ts';
import { describePace, describeWhatIsLeft } from '#src/pages/DashboardPage/describe-pace.ts';

interface RunningOutLineProperties {
  readonly pace: CategoryPace;
  readonly month: Month;
}

export function RunningOutLine({ pace, month }: RunningOutLineProperties) {
  return (
    <Flex component="li" vertical gap={2} data-testid={`running-out-${pace.name}`}>
      <Flex justify="space-between" gap={8} align="center">
        <Flex gap={6} align="center">
          <WarningTwoTone aria-hidden twoToneColor="#fa8c16" />
          <Link to={getCategoryMonthLink(pace.name, month)}>{pace.name}</Link>
        </Flex>
        <PanelLink to={`/cover/${pace.categoryId}`} aria-label={`Cover ${pace.name}`}>
          Cover
        </PanelLink>
      </Flex>
      <Typography.Text type="warning">{describePace(pace)}</Typography.Text>
      <Muted small>{describeWhatIsLeft(pace)}</Muted>
    </Flex>
  );
}
