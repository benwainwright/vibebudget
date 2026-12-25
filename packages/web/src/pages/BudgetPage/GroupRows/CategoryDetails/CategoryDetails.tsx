import { Flex } from 'antd';
import { ScheduledPayments } from '../../../../components/ScheduledPayments/ScheduledPayments.tsx';
import { TargetProgressBar } from '../../../../components/TargetProgressBar/TargetProgressBar.tsx';
import { CategoryLink } from '../CategoryLink/CategoryLink.tsx';
import { CategoryTarget } from '../CategoryTarget/CategoryTarget.tsx';
import type { RowProperties } from '../row-tools.ts';

export function CategoryDetails({ category, tools }: RowProperties) {
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <CategoryLink category={category} tools={tools} />
      {category.targetRule && category.targetProgress && (
        <TargetProgressBar name={category.name} rule={category.targetRule} progress={category.targetProgress} />
      )}
      <Flex vertical align="flex-start">
        <CategoryTarget category={category} tools={tools} />
        <ScheduledPayments name={category.name} payments={category.scheduled} />
      </Flex>
    </div>
  );
}
