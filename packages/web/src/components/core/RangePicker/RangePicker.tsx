import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { Button, Flex } from 'antd';
import { stepWithin } from '#src/lib/report-range.ts';
import { DatesFields, type DatesFieldsProperties } from './DatesFields.tsx';
import styles from './RangePicker.module.css';

const STEPS = [
  { label: 'Previous', direction: -1, icon: <LeftOutlined aria-hidden /> },
  { label: 'Next', direction: 1, icon: <RightOutlined aria-hidden /> },
] as const;

export function RangePicker<Preset extends string>(properties: DatesFieldsProperties<Preset>) {
  const { range, onChange, first, last } = properties;
  const [previous, following] = STEPS.map(({ label, direction, icon }) => {
    const next = stepWithin(range, { direction, first, last });
    return (
      <Button
        key={label}
        icon={icon}
        aria-label={label}
        {...(next === null
          ? { disabled: true }
          : {
              onClick: () => {
                onChange(next);
              },
            })}
      />
    );
  });
  return (
    <Flex gap={8} align="center" wrap className={String(styles['rangePicker'])}>
      {previous}
      <DatesFields {...properties} />
      {following}
    </Flex>
  );
}
