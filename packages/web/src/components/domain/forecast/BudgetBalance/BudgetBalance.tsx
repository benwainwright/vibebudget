import { Button } from 'antd';
import { Notice } from '#src/components/core/Notice.tsx';
import { type Funding, getBalanceReason, describeBalanceTitle } from './balance-text.ts';
import styles from './BudgetBalance.module.css';
import { ShortList } from './ShortList.tsx';
import { useBudgetBalance } from './useBudgetBalance.ts';

export interface BudgetBalanceProperties {
  readonly funding: Funding;
  readonly subject?: string | undefined;
}

export function BudgetBalance({ funding, subject }: BudgetBalanceProperties) {
  const { isListed, toggleList, short } = useBudgetBalance({ funding });
  return (
    <Notice
      kind="standing"
      data-testid="budget-balance"
      className={String(styles['budgetBalance'])}
      type={funding.balances ? 'success' : 'error'}
      showIcon
      title={
        <>
          <strong>{describeBalanceTitle(funding, subject)}</strong>. <span>{getBalanceReason(funding)}</span>{' '}
          {short.length > 0 && (
            <Button type="link" className={String(styles['toggle'])} aria-expanded={isListed} onClick={toggleList}>
              {isListed ? 'Hide' : 'Show which'}
            </Button>
          )}
          {isListed && <ShortList short={short} />}
        </>
      }
    />
  );
}
