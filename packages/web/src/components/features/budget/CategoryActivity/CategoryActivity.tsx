import { type BudgetCategoryLine, formatMonth, type Month } from '@budget/core';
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
  return (
    <>
      <PlainButton
        disabled={disabled}
        aria-label={`What makes up activity in ${category.name}: ${money(category.activity)}`}
        style={{ textDecoration: 'underline dotted' }}
        onClick={open}
      >
        {cell(category.activity)}
      </PlainButton>
      <SlideIn
        open={isOpen}
        onClose={close}
        title={`Activity in ${category.name}, ${formatMonth(month)}`}
        isWide
      >
        <ActivityList month={month} category={category} />
      </SlideIn>
    </>
  );
}
