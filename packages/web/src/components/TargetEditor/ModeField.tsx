import type { TargetMode } from '@budget/core';
import { Field } from '#src/components/Field.tsx';
import { Flex } from 'antd';
import { ChoiceList } from '#src/components/ChoiceList/ChoiceList.tsx';
import { Muted } from '#src/components/Muted.tsx';

interface ModeOption {
  readonly value: TargetMode;
  readonly label: string;
  readonly help: string;
}

interface ModeFieldProperties {
  readonly label: string;
  readonly value: TargetMode;
  readonly onChange: (mode: TargetMode) => void;
  readonly options: ModeOption[];
}

export function ModeField({ label, value, onChange, options }: ModeFieldProperties) {
  return (
    <Field label={label}>
      {(control) => (
        <ChoiceList<TargetMode, ModeOption>
          {...control}
          value={value}
          onChange={onChange}
          options={options.map((option) => ({ value: option.value, label: option.label, help: option.help }))}
          optionRender={(option) => (
            <Flex vertical style={{ whiteSpace: 'normal' }}>
              <span>{option.label}</span>
              <Muted small>{option.data.help}</Muted>
            </Flex>
          )}
          style={{ width: '100%' }}
        />
      )}
    </Field>
  );
}
