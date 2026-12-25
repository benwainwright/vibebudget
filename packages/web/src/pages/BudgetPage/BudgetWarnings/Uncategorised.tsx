import type { Month } from '@budget/core';
import { Alert } from 'antd';
import { Link } from 'react-router';
import { searchLink } from '../../../lib/search-link.ts';

interface UncategorisedProperties {
  readonly month: Month;
  readonly count: number;
}

export function Uncategorised({ month, count }: UncategorisedProperties) {
  const need = count === 1 ? 'transaction this month needs' : 'transactions this month need';
  return (
    <Alert
      type="info"
      title={
        <>
          {count} {need} a category. <Link to={searchLink(`category = none and month = ${month}`)}>Categorise them</Link>
        </>
      }
    />
  );
}
