import type { BudgetCategoryLine, Month } from '@budget/core';
import { Flex } from 'antd';
import { isUnsaved } from '#src/cache/temporary-id.ts';
import { BillsShort } from '#src/components/features/budget/BillsShort/BillsShort.tsx';
import { PlainButton } from '#src/components/core/PlainButton.tsx';
import { AvailableTag } from '#src/pages/BudgetPage/AvailableTag.tsx';
import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { useAvailableCell } from './useAvailableCell.ts';

interface AvailableCellProperties {
  readonly category: BudgetCategoryLine;
  readonly month: Month;
}

export function AvailableCell({ category, month }: AvailableCellProperties) {
  const { moveMoney } = useAvailableCell(category, month);
  return (
    <td className="num">
      <Flex vertical gap={4} align="flex-end">
        <PlainButton disabled={isUnsaved(category.id)} onClick={moveMoney}>
          <AvailableTag category={category} month={month} />
          <SpokenOnly>, move money for {category.name}</SpokenOnly>
        </PlainButton>
        <BillsShort name={category.name} short={category.billsShort} />
      </Flex>
    </td>
  );
}
