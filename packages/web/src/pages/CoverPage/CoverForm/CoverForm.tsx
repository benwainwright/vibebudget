import type { BudgetCategoryLine, BudgetGroupLine, BudgetMonth, Dashboard, Month } from '@budget/core';
import { Flex, Typography } from 'antd';
import { MoneyField } from '#src/components/domain/money/MoneyField.tsx';
import { ENTER_AMOUNT } from '#src/lib/problem-texts.ts';

import { CategoryChoices } from '#src/components/domain/categories/CategoryChoices.tsx';
import { FindCategory } from '#src/components/domain/categories/FindCategory.tsx';
import { NoSources } from './NoSources.tsx';
import { AllDone } from '#src/components/domain/categories/AllDone/AllDone.tsx';
import { describeShortfallText } from '#src/pages/CoverPage/shortfall.ts';
import { useCoverForm } from './useCoverForm.ts';

export interface CoverFormProperties {
  readonly month: Month;
  readonly budget: BudgetMonth;
  readonly group: BudgetGroupLine;
  readonly line: BudgetCategoryLine;
  readonly known: Dashboard | undefined;
  readonly isNow: boolean;
  readonly onClose: () => void;
}

export function CoverForm(properties: CoverFormProperties) {
  const { need, text, setText, find, setFind, isWrong, sources, take } = useCoverForm(properties);
  const { line, isNow, onClose } = properties;
  if (need.short === 0) {
    return <AllDone onClose={onClose}>{`${line.name} has what it needs.`}</AllDone>;
  }
  return (
    <Flex vertical gap={16}>
      <Typography.Text data-testid="cover-need">{describeShortfallText(line, need)}</Typography.Text>
      <MoneyField label="Amount to move" value={text} onChange={setText} error={isWrong ? ENTER_AMOUNT : undefined} />
      <FindCategory found={sources.length} value={find} onChange={setFind}>
        Choose where it comes from. If that has less, it gives what it has.
        {isNow && ' Each says whether its own bills due before your next pay day would still be covered.'}
      </FindCategory>
      {sources.length === 0 ? (
        <NoSources find={find} onSearch={setFind} />
      ) : (
        <CategoryChoices label="Take it from" choices={sources} disabled={isWrong} onChoose={take} />
      )}
    </Flex>
  );
}
