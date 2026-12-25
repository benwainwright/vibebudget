import { Flex, Button } from 'antd';
import type { TargetFormProperties } from '../TargetForm.tsx';

type TargetButtonsProperties = Readonly<Pick<TargetFormProperties, 'onDelete' | 'onCancel'>>;

export function TargetButtons({ onDelete, onCancel }: TargetButtonsProperties) {
  return (
    <Flex gap={8} justify="end">
      {onDelete && (
        <Button danger onClick={onDelete} style={{ marginRight: 'auto' }}>
          Delete
        </Button>
      )}
      <Button onClick={onCancel}>Cancel</Button>
      <Button type="primary" htmlType="submit">
        Save target
      </Button>
    </Flex>
  );
}
