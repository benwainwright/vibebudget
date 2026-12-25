import type { BudgetCategoryLine, BudgetGroupLine, BudgetMonth, Dashboard, Month } from '@budget/core';
import { Alert, Flex, Typography } from 'antd';
import { AmountToMove } from '../../../components/AmountToMove/AmountToMove.tsx';
import { CategoryChoices } from '../../../components/CategoryChoices/CategoryChoices.tsx';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { Covered } from '../Covered/Covered.tsx';
import { shortfallText } from '../shortfall.ts';
import { useCoverForm } from './useCoverForm.ts';

export interface CoverFormProperties {
  readonly month: Month;
  readonly budget: BudgetMonth;
  readonly group: BudgetGroupLine;
  readonly line: BudgetCategoryLine;
  readonly known: Dashboard | undefined;
  readonly isNow: boolean;
  readonly fromBudget: boolean;
  readonly onClose: () => void;
}

export function CoverForm(properties: CoverFormProperties) {
  const { need, text, setText, isWrong, sources, take } = useCoverForm(properties);
  const { line, isNow, fromBudget, onClose } = properties;
  if (need.short === 0) return <Covered name={line.name} fromBudget={fromBudget} onClose={onClose} />;
  return (
    <Flex vertical gap={16}>
      <Typography.Text data-testid="cover-need">{shortfallText(line, need)}</Typography.Text>
      <AmountToMove id="cover-amount" value={text} wrong={isWrong} onChange={setText}>
        <Muted small>
          Tap where it comes from. If that has less, it gives what it has.
          {isNow && ' Each says whether its own bills due before your next pay would still be covered.'}
        </Muted>
      </AmountToMove>
      {sources.length === 0 ? (
        <Alert type="warning" title="No category has money left to move this month." />
      ) : (
        <CategoryChoices label="Take it from" choices={sources} disabled={isWrong} onChoose={take} />
      )}
    </Flex>
  );
}
