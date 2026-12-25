import type { BudgetCategoryLine, Month } from '@budget/core';
import { Flex } from 'antd';
import { isUnsaved } from '../../../../cache/temporary-id.ts';
import { BillsShort } from '../../../../components/BillsShort/BillsShort.tsx';
import { PlainButton } from '../../../../components/PlainButton/PlainButton.tsx';
import { AvailableTag } from '../../AvailableTag/AvailableTag.tsx';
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
        <PlainButton aria-label={`Move money for ${category.name}`} disabled={isUnsaved(category.id)} onClick={moveMoney}>
          <AvailableTag category={category} month={month} />
        </PlainButton>
        <BillsShort name={category.name} short={category.billsShort} />
      </Flex>
    </td>
  );
}
