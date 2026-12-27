import { Subtitle } from '#src/components/core/Subtitle.tsx';
import { Flex, Button } from 'antd';
import type { CategorySummaryProperties } from './CategorySummary.tsx';

type SummaryHeadingProperties = Readonly<Pick<CategorySummaryProperties, 'categories' | 'onClear'>>;

export function SummaryHeading({ categories, onClear }: SummaryHeadingProperties) {
  return (
    <Flex justify="space-between" align="center" gap={8}>
      <Subtitle isUnderPage>{categories.length} chosen</Subtitle>
      <Button
        type="link"
        size="small"
        aria-label="Clear selection"
        onClick={onClear}
        style={{ paddingInline: 0 }}
      >
        Clear
      </Button>
    </Flex>
  );
}
