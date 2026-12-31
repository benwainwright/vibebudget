import { Subtitle } from '#src/components/core/Subtitle.tsx';
import type { FormProperties } from './types.ts';
import type { CategoryGroup } from '@budget/core';
import { sortItems } from '#src/budget/arrange-budget.ts';
import { Flex, Typography, Button } from 'antd';

export function HiddenCategories({ data, edits }: Omit<FormProperties, 'onClose'>) {
  const listHidden = (group: CategoryGroup) =>
    sortItems(data.categories.filter((category) => category.hidden && category.groupId === group.id));
  const groups = sortItems(data.groups).filter((group) => listHidden(group).length > 0);
  return (
    <Flex vertical gap={16}>
      {groups.length === 0 && <Typography.Text type="secondary">Nothing is hidden now.</Typography.Text>}
      {groups.map((group) => (
        <Flex key={group.id} vertical gap={4}>
          <Subtitle>{group.name}</Subtitle>
          {listHidden(group).map((category) => (
            <Flex key={category.id} justify="space-between" align="center" gap={8}>
              {category.name}
              <Button
                size="small"
                aria-label={`Show ${category.name}`}
                onClick={() => {
                  edits.updateCategory.mutate({ id: category.id, hidden: false });
                }}
              >
                Show
              </Button>
            </Flex>
          ))}
        </Flex>
      ))}
    </Flex>
  );
}
