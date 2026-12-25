import { type Month, addMonths, MAX_FORECAST_MONTHS, monthRange, formatMonth } from '@budget/core';
import { Flex, Button } from 'antd';
import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { SelectField } from '../../../../components/SelectField/SelectField.tsx';

interface MonthPickerProperties {
  readonly first: Month;
  readonly value: Month;
  readonly onChange: (month: Month) => void;
}

export function MonthPicker({ first, value, onChange }: MonthPickerProperties) {
  const last = addMonths(first, MAX_FORECAST_MONTHS);
  return (
    <Flex gap={8} align="flex-end">
      <Button
        icon={<LeftOutlined aria-hidden />}
        aria-label="Month before"
        disabled={value === first}
        onClick={() => {
          onChange(addMonths(value, -1));
        }}
      />
      <SelectField
        label="Month"
        value={value}
        onChange={(next) => {
          onChange(next as Month);
        }}
        options={monthRange(first, last).map((month) => ({ value: month, label: formatMonth(month) }))}
        style={{ flex: 1 }}
      />
      <Button
        icon={<RightOutlined aria-hidden />}
        aria-label="Month after"
        disabled={value === last}
        onClick={() => {
          onChange(addMonths(value, 1));
        }}
      />
    </Flex>
  );
}
