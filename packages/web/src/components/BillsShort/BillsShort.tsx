import { Tag } from 'antd';
import { WarningOutlined } from '@ant-design/icons';
import { money } from '../../lib/format.ts';

export function BillsShort({ name, short }: { name: string; short: number }) {
  if (short <= 0) return null;
  return (
    <Tag
      color="red"
      icon={<WarningOutlined aria-hidden />}
      title={`${name} needs ${money(short)} more to cover the scheduled payments still to come before pay day`}
      data-testid="bills-short"
    >
      {money(short)} short
    </Tag>
  );
}
