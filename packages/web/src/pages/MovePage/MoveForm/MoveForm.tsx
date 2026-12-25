import type { BudgetCategoryLine, BudgetMonth, Month } from '@budget/core';
import { Alert, Flex, Typography } from 'antd';
import { AmountToMove } from '../../../components/AmountToMove/AmountToMove.tsx';
import { CategoryChoices } from '../../../components/CategoryChoices/CategoryChoices.tsx';
import { FindCategory } from '../../../components/FindCategory/FindCategory.tsx';
import { money } from '../../../lib/format.ts';
import { useMoveForm } from './useMoveForm.ts';

export interface MoveFormProperties {
  readonly month: Month;
  readonly budget: BudgetMonth;
  readonly line: BudgetCategoryLine;
  readonly given: boolean;
  readonly onGiven: () => void;
}

export function MoveForm(properties: MoveFormProperties) {
  const { text, setText, find, setFind, isTooMuch, isWrong, places, give } = useMoveForm(properties);
  const { line, given } = properties;
  if (line.available <= 0) return <Alert type="info" title={`${line.name} has no money to move this month.`} />;
  return (
    <Flex vertical gap={16}>
      <Typography.Text>
        {line.name} has {money(line.available)}.
      </Typography.Text>
      <AmountToMove id="move-amount" value={text} wrong={isWrong} onChange={setText}>
        {isTooMuch && (
          <Typography.Text type="danger" style={{ fontSize: 12 }}>
            {line.name} only has {money(line.available)} to move.
          </Typography.Text>
        )}
      </AmountToMove>
      <FindCategory id="move-find" value={find} onChange={setFind}>
        Tap where it goes.
      </FindCategory>
      {places.length === 0 ? (
        <Alert type="info" title={`No category is called “${find.trim()}”.`} />
      ) : (
        <CategoryChoices label="Move it to" choices={places} disabled={isWrong || given} onChoose={give} />
      )}
    </Flex>
  );
}
