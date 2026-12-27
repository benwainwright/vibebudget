import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { addMonths, formatMonth, MAX_FORECAST_MONTHS, monthRange, type Month } from '@budget/core';
import { Button, Flex } from 'antd';
import { SelectField } from '#src/components/core/SelectField.tsx';

interface MonthPickerProperties {
  readonly first: Month;
  readonly value: Month;
  readonly onChange: (month: Month) => void;
}

export function MonthPicker({ first, value, onChange }: MonthPickerProperties) {
  const last = addMonths(first, MAX_FORECAST_MONTHS);
  const options = monthRange(first, last).map((month) => ({
    value: month,
    label: formatMonth(month),
  }));
  const step = (by: -1 | 1) => () => {
    onChange(addMonths(value, by));
  };
  return (
    <Flex gap={8} align="flex-end">
      <Button
        icon={<LeftOutlined aria-hidden />}
        aria-label="Month before"
        disabled={value === first}
        onClick={step(-1)}
      />
      <SelectField
        label="Month"
        value={value}
        onChange={onChange}
        options={options}
        style={{ flex: 1 }}
      />
      <Button
        icon={<RightOutlined aria-hidden />}
        aria-label="Month after"
        disabled={value === last}
        onClick={step(1)}
      />
    </Flex>
  );
}
