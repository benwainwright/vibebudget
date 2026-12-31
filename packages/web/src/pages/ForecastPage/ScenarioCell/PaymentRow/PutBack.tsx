import { addTip } from '#src/lib/tip.ts';
import { RollbackOutlined } from '@ant-design/icons';
import { Button } from 'antd';

interface PutBackProperties {
  readonly name: string;
  readonly recurringId: string;
  readonly onPutBack: (recurringId: string) => void;
}

export function PutBack({ name, recurringId, onPutBack }: PutBackProperties) {
  return (
    <Button
      type="text"
      icon={<RollbackOutlined aria-hidden />}
      aria-label={`Put ${name} back`}
      {...addTip('Put back as in your budget')}
      onClick={() => {
        onPutBack(recurringId);
      }}
    />
  );
}
