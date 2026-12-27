import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { Explained } from '#src/components/core/Explained/Explained.tsx';
import { Tag } from 'antd';
import styles from './BillsShort.module.css';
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
    <Explained
      label="Bills still to pay"
      text={`${name} needs ${money(short)} more to cover the scheduled payments still to come before pay day.`}
    >
      <Tag
        className={String(styles['billsShort'])}
        color="red"
        icon={<WarningOutlined aria-hidden />}
        data-testid="bills-short"
      >
        {money(short)} short
      </Tag>
      <SpokenOnly> for bills from {name}</SpokenOnly>
    </Explained>
  );
}
