import { EyeInvisibleOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Flex } from 'antd';
import type { CategoriesData } from '../../../budget/arrange-budget.ts';
import type { Editing } from '../../../components/CategoryEditor/types.ts';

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
        <Button
          type="text"
          icon={<EyeInvisibleOutlined aria-hidden />}
          onClick={() => {
            onEdit({ kind: 'hidden' });
          }}
        >
          Hidden categories ({hiddenCount})
        </Button>
      )}
    </Flex>
  );
}
