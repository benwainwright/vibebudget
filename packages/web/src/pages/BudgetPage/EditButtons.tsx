import { PlusOutlined } from '@ant-design/icons';
import { Button, Flex } from 'antd';
import { HiddenButton } from '#src/components/core/HiddenButton.tsx';
import type { CategoriesData } from '#src/budget/arrange-budget.ts';
import type { Editing } from '#src/components/features/budget/CategoryEditor/types.ts';

interface EditButtonsProperties {
  readonly list: CategoriesData | undefined;
  readonly onEdit: (editing: Editing) => void;
}

export function EditButtons({ list, onEdit }: EditButtonsProperties) {
  const hiddenCount = (list?.categories ?? []).filter((category) => category.hidden).length;
  return (
    <Flex gap={8} align="center" wrap>
      <Button
        icon={<PlusOutlined aria-hidden />}
        disabled={!list}
        onClick={() => {
          onEdit({ kind: 'new-group' });
        }}
      >
        Add group
      </Button>
      {hiddenCount > 0 && (
        <HiddenButton
          what="categories"
          count={hiddenCount}
          onClick={() => {
            onEdit({ kind: 'hidden' });
          }}
        />
      )}
    </Flex>
  );
}
