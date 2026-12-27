import { tip } from '#src/lib/tip.ts';
import type { Month } from '@budget/core';
import { Tag } from 'antd';
import { clsx } from 'clsx';
import { Link } from 'react-router';
import { searchLink } from '#src/lib/search-link.ts';
import styles from './BudgetWarnings.module.css';

interface UncategorisedProperties {
  readonly month: Month;
  readonly count: number;
}

export function Uncategorised({ month, count }: UncategorisedProperties) {
  return (
    <Link
      to={searchLink(`category = none and month = ${month}`)}
      {...tip('Categorise these transactions')}
    >
      <Tag color="blue" className={clsx(styles['warning'])}>
        {count} {count === 1 ? 'needs' : 'need'} a category
      </Tag>
    </Link>
  );
}
