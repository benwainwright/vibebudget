import { type Account } from '@budget/core';

import { Flex } from 'antd';
import { SwitchField } from '#src/components/core/SwitchField.tsx';
import { CategorySelect } from '#src/components/domain/categories/CategorySelect/CategorySelect.tsx';
import { usePotSpending } from './usePotSpending.ts';

export interface PotSpendingProperties {
  readonly pot: Account;
}

export function PotSpending({ pot }: PotSpendingProperties) {
  const { spentOn, switchTo, save, isOn } = usePotSpending({ pot });
  return (
    <Flex vertical gap={12}>
      <SwitchField
        label="Money put in here is spent"
        description="For a pot you can’t take money out of yourself, such as Monzo’s investment round-ups."
        checked={isOn}
        onChange={switchTo}
        saving={save}
      />
      {isOn && (
        <div style={{ maxWidth: 320 }}>
          <CategorySelect
            label="Spent on"
            isOwnOnly
            isRequired
            value={spentOn}
            onChange={save.mutate}
          />
        </div>
      )}
    </Flex>
  );
}
