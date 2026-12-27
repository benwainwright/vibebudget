import { Button } from 'antd';
import { Notice } from '#src/components/core/Notice.tsx';
import { type Funding, balanceReason, balanceTitle } from './balance-text.ts';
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
          <strong>{balanceTitle(funding, subject)}</strong>. <span>{balanceReason(funding)}</span>{' '}
          {short.length > 0 && (
            <Button
              type="link"
              className={String(styles['toggle'])}
              aria-expanded={isListed}
              onClick={toggleList}
            >
              {isListed ? 'Hide' : 'Show which'}
            </Button>
          )}
          {isListed && <ShortList short={short} />}
        </>
      }
    />
  );
}
