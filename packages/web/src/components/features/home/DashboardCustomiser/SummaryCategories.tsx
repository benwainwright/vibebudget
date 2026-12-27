import { Subtitle } from '#src/components/core/Subtitle.tsx';
import { Flex } from 'antd';
import { ChoiceList } from '#src/components/core/ChoiceList/ChoiceList.tsx';
import type { useDashboardCustomiser } from './useDashboardCustomiser.ts';
import type { DashboardCustomiserProperties } from './DashboardCustomiser.tsx';

type SummaryCategoriesProperties = Readonly<
  Pick<ReturnType<typeof useDashboardCustomiser>, 'options'> &
    Pick<DashboardCustomiserProperties, 'layout' | 'onChange'>
>;

export function SummaryCategories({ options, layout, onChange }: SummaryCategoriesProperties) {
  return (
    <Flex vertical gap={6}>
      <Subtitle>In the budget summary</Subtitle>
      <ChoiceList
        mode="multiple"
        aria-label="Categories in the budget summary"
        placeholder="Choose categories"
        value={layout.categories}
        options={options}
        showSearch={{ optionFilterProp: 'label' }}
        onChange={(chosen: string[]) => {
          onChange({ ...layout, categories: chosen });
        }}
        style={{ width: '100%' }}
      />
    </Flex>
  );
}
