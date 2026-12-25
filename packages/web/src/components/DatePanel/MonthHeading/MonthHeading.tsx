import type { Dayjs } from 'dayjs';
import { Flex, Button, Typography } from 'antd';
import { LeftOutlined, RightOutlined } from '@ant-design/icons';

interface MonthHeadingProperties {
  readonly onChange: (date: Dayjs) => void;
  readonly value: Dayjs;
}

export function MonthHeading({ onChange, value }: MonthHeadingProperties) {
  return (
    <Flex justify="space-between" align="center" style={{ padding: '4px 8px' }}>
      <Button
        type="text"
        size="small"
        icon={<LeftOutlined aria-hidden />}
        aria-label="Previous month"
        onClick={() => {
          onChange(value.subtract(1, 'month'));
        }}
      />
      <Typography.Text strong>{value.format('MMMM YYYY')}</Typography.Text>
      <Button
        type="text"
        size="small"
        icon={<RightOutlined aria-hidden />}
        aria-label="Next month"
        onClick={() => {
          onChange(value.add(1, 'month'));
        }}
      />
    </Flex>
  );
}
