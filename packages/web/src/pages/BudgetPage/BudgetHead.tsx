import { clsx } from 'clsx';
import styles from './BudgetTable/BudgetTable.module.css';

export function BudgetHead() {
  return (
    <thead>
      <tr>
        <th>Category</th>
        <th className={clsx('num', styles['assigned'])}>Assigned</th>
        <th className={clsx('num hide-narrow', styles['activity'])}>Activity</th>
        <th className={clsx('num', styles['available'])}>Available</th>
      </tr>
    </thead>
  );
}
