import { SummaryCategories } from './SummaryCategories/SummaryCategories.tsx';
import { SectionOrder } from './SectionOrder/SectionOrder.tsx';
import type { DashboardLayout } from '@budget/core';

import { SlideIn } from '../SlideIn/SlideIn.tsx';
import { Flex } from 'antd';

import { useDashboardCustomiser } from './useDashboardCustomiser.ts';

export interface DashboardCustomiserProperties {
  readonly open: boolean;
  readonly layout: DashboardLayout;
  readonly onChange: (layout: DashboardLayout) => void;
  readonly onClose: () => void;
}

export function DashboardCustomiser({ open, layout, onChange, onClose }: DashboardCustomiserProperties) {
  const { options } = useDashboardCustomiser();

  return (
    <SlideIn open={open} onClose={onClose} title="Customise the home page">
      <Flex vertical gap={20}>
        <SectionOrder layout={layout} onChange={onChange} />
        <SummaryCategories options={options} layout={layout} onChange={onChange} />
      </Flex>
    </SlideIn>
  );
}
