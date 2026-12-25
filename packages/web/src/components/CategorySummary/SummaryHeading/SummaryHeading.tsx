import { Flex, Typography, Button } from 'antd';
import type { CategorySummaryProperties } from '../CategorySummary.tsx';

type SummaryHeadingProperties = Readonly<Pick<CategorySummaryProperties, 'categories' | 'onClear'>>;

export function SummaryHeading({ categories, onClear }: SummaryHeadingProperties) {
  return (
    <Flex justify="space-between" align="center" gap={8}>
      <Typography.Text strong>{categories.length === 1 ? categories[0]?.name : `${String(categories.length)} categories`}</Typography.Text>
      <Button type="link" size="small" aria-label="Clear selection" onClick={onClear} style={{ paddingInline: 0 }}>
        Clear
      </Button>
    </Flex>
  );
}
