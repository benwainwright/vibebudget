import { hasText } from '@budget/core';
import type { BudgetCategoryLine, BudgetMonth, Month } from '@budget/core';
import { Flex, Typography } from 'antd';
import { Notice } from '#src/components/core/Notice.tsx';
import { MoneyField } from '#src/components/domain/money/MoneyField.tsx';

import { CategoryChoices } from '#src/components/domain/categories/CategoryChoices.tsx';
import { NoMatches } from '#src/components/core/NoMatches.tsx';
import { FindCategory } from '#src/components/domain/categories/FindCategory.tsx';
import { money } from '#src/lib/format.ts';
import { useMoveForm } from './useMoveForm.ts';

export interface MoveFormProperties {
  readonly month: Month;
  readonly budget: BudgetMonth;
  readonly line: BudgetCategoryLine;
  readonly given: boolean;
  readonly onGiven: () => void;
}

export function MoveForm(properties: MoveFormProperties) {
  const { text, setText, find, setFind, problem, places, give } = useMoveForm(properties);
  const { line, given } = properties;
  if (line.available <= 0) {
    return <Notice type="info" title={`${line.name} has no money to move this month.`} />;
  }
  return (
    <Flex vertical gap={16}>
      <Typography.Text>
        {line.name} has {money(line.available)}.
      </Typography.Text>
      <MoneyField label="Amount to move" value={text} onChange={setText} error={problem} />
      <FindCategory found={places.length} value={find} onChange={setFind}>
        Choose where it goes.
      </FindCategory>
      {places.length === 0 ? (
        <NoMatches what="categories" search={find} />
      ) : (
        <CategoryChoices
          label="Move it to"
          choices={places}
          disabled={hasText(problem) || given}
          onChoose={give}
        />
      )}
    </Flex>
  );
}
