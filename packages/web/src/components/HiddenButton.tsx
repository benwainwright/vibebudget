import { EyeInvisibleOutlined } from '@ant-design/icons';
import { Button } from 'antd';

interface HiddenButtonProperties {
  readonly what: string;
  readonly count: number;
  readonly onClick: () => void;
}

export function HiddenButton({ what, count, onClick }: HiddenButtonProperties) {
  return (
    <Button type="text" icon={<EyeInvisibleOutlined aria-hidden />} onClick={onClick}>
      Hidden {what} ({count})
    </Button>
  );
}
