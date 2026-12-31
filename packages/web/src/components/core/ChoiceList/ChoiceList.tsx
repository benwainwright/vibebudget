import { pickDefined } from '@budget/core';
import { Select, type SelectProps } from 'antd';
import type { DefaultOptionType, RefSelectProps } from 'antd/es/select';
import type { Ref } from 'react';
import { moveOnWithTab } from '#src/lib/tab-moves-on.ts';
import { compareTypedFirst } from './typed-first.ts';
import { useChoiceList } from './useChoiceList.ts';

type ChoiceListProperties<Value, Option extends DefaultOptionType> = Readonly<
  Omit<SelectProps<Value, Option>, 'onInputKeyDown' | 'labelRender'> & { ref?: Ref<RefSelectProps> }
>;

export function ChoiceList<Value = string, Option extends DefaultOptionType = DefaultOptionType>({
  'aria-describedby': notes,
  ...list
}: ChoiceListProperties<Value, Option>) {
  const { describedBy, getIdOf } = useChoiceList({ value: list.value, describedBy: notes });
  return (
    <Select<Value, Option>
      {...(list.mode === 'tags' && { showSearch: { filterSort: compareTypedFirst } })}
      {...list}
      {...pickDefined({ 'aria-describedby': describedBy })}
      onInputKeyDown={moveOnWithTab}
      labelRender={({ label, value }) => <span id={getIdOf(value)}>{label ?? value}</span>}
    />
  );
}
