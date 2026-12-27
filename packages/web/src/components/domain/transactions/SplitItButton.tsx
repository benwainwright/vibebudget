import { PlusOutlined } from '@ant-design/icons';
import { Button } from 'antd';

interface SplitItButtonProperties {
  readonly onClick: () => void;
}

export function SplitItButton({ onClick }: SplitItButtonProperties) {
  return (
    <Button block icon={<PlusOutlined aria-hidden />} onClick={onClick}>
      Split it
    </Button>
  );
}
