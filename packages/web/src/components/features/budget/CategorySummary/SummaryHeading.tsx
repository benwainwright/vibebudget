import { Subtitle } from '#src/components/core/Subtitle.tsx';
import { ClearSelection } from '#src/components/core/ClearSelection.tsx';
import { Flex } from 'antd';
import type { CategorySummaryProperties } from './CategorySummary.tsx';

type SummaryHeadingProperties = Readonly<Pick<CategorySummaryProperties, 'categories' | 'onClear'>>;

export function SummaryHeading({ categories, onClear }: SummaryHeadingProperties) {
  return (
    <Flex justify="space-between" align="center" gap={8}>
      <Subtitle isUnderPage>{categories.length} chosen</Subtitle>
      <ClearSelection onClear={onClear} />
    </Flex>
  );
}
