import type {
  BudgetCategoryLine,
  BudgetGroupLine,
  BudgetMonth,
  Dashboard,
  Month,
} from '@budget/core';
import { Flex, Typography } from 'antd';
import { MoneyField } from '#src/components/domain/money/MoneyField.tsx';
import { ENTER_AMOUNT } from '#src/lib/problem-texts.ts';

import { CategoryChoices } from '#src/components/domain/categories/CategoryChoices.tsx';
import { FindCategory } from '#src/components/domain/categories/FindCategory.tsx';
import { NoSources } from './NoSources.tsx';
import { Covered } from '#src/pages/CoverPage/Covered.tsx';
import { shortfallText } from '#src/pages/CoverPage/shortfall.ts';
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
  const { need, text, setText, find, setFind, isWrong, sources, take } = useCoverForm(properties);
  const { line, isNow, fromBudget, onClose } = properties;
  if (need.short === 0) {
    return <Covered name={line.name} fromBudget={fromBudget} onClose={onClose} />;
  }
  return (
    <Flex vertical gap={16}>
      <Typography.Text data-testid="cover-need">{shortfallText(line, need)}</Typography.Text>
      <MoneyField
        label="Amount to move"
        value={text}
        onChange={setText}
        error={isWrong ? ENTER_AMOUNT : undefined}
      />
      <FindCategory found={sources.length} value={find} onChange={setFind}>
        Choose where it comes from. If that has less, it gives what it has.
        {isNow &&
          ' Each says whether its own bills due before your next pay would still be covered.'}
      </FindCategory>
      {sources.length === 0 ? (
        <NoSources find={find} />
      ) : (
        <CategoryChoices
          label="Take it from"
          choices={sources}
          disabled={isWrong}
          onChoose={take}
        />
      )}
    </Flex>
  );
}
