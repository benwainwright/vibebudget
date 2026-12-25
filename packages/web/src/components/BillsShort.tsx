import { Tag } from 'antd';
import { WarningOutlined } from '@ant-design/icons';
import { money } from '#src/lib/format.ts';

interface BillsShortProperties {
  readonly name: string;
  readonly short: number;
}

export function BillsShort({ name, short }: BillsShortProperties) {
  if (short <= 0) {
    return null;
  }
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
