import { type BudgetCategoryLine, formatMonth, type Month } from '@budget/core';
import { activityWithCash } from '#src/budget/activity-with-cash.ts';
import { Muted } from '#src/components/core/Muted.tsx';
import { PlainButton } from '#src/components/core/PlainButton.tsx';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { cell, money } from '#src/lib/format.ts';
import { ActivityList } from './ActivityList.tsx';
import { useCategoryActivityPanel } from './useCategoryActivityPanel.ts';

interface CategoryActivityProperties {
  readonly month: Month;
  readonly category: BudgetCategoryLine;
  readonly disabled: boolean;
}

export function CategoryActivity({ month, category, disabled }: CategoryActivityProperties) {
  const { isOpen, open, close } = useCategoryActivityPanel();
  const total = activityWithCash(category);
  const { cashActivity = 0 } = category;
  const title = `${category.name}, ${formatMonth(month)}`;
  return (
    <>
      <PlainButton
        disabled={disabled}
        aria-label={`What makes up activity in ${category.name}: ${money(total)}`}
        style={{ textDecoration: 'underline dotted' }}
        onClick={open}
      >
        {cell(total)}
      </PlainButton>
      {cashActivity !== 0 && (
        <div>
          <Muted small>{money(Math.abs(cashActivity))} in cash</Muted>
        </div>
      )}
      <SlideIn open={isOpen} onClose={close} title={title} isWide>
        <ActivityList month={month} category={category} title={title} />
      </SlideIn>
    </>
  );
}
