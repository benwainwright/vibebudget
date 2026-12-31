import { SummaryCategories } from './SummaryCategories.tsx';
import { SectionOrder } from './SectionOrder.tsx';
import type { DashboardLayout, DashboardSection } from '@budget/core';

import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { SavedNote } from '#src/components/core/SavedNote/SavedNote.tsx';
import type { Saving } from '#src/components/core/SavedNote/saving.ts';
import { Flex } from 'antd';

import { useDashboardCustomiser } from './useDashboardCustomiser.ts';

export interface DashboardCustomiserProperties {
  readonly open: boolean;
  readonly layout: DashboardLayout;
  readonly shownOrder: readonly DashboardSection[];
  readonly saving: Saving;
  readonly onChange: (layout: DashboardLayout) => void;
  readonly onClose: () => void;
}

export function DashboardCustomiser({ open, layout, shownOrder, saving, onChange, onClose }: DashboardCustomiserProperties) {
  const { options } = useDashboardCustomiser();

  return (
    <SlideIn open={open} onClose={onClose} title="Customise the home page" extra={<SavedNote saving={saving} />}>
      <Flex vertical gap={20}>
        <SectionOrder layout={layout} shownOrder={shownOrder} onChange={onChange} />
        <SummaryCategories options={options} layout={layout} onChange={onChange} />
      </Flex>
    </SlideIn>
  );
}
