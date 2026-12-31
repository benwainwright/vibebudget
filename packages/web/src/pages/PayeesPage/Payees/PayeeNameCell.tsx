import type { PayeeSummary } from '@budget/core';
import { Flex, Tag } from 'antd';
import { Link } from 'react-router';
import { getClause, searchLink } from '#src/lib/search-link.ts';

interface PayeeNameCellProperties {
  readonly payee: PayeeSummary;
}

export function PayeeNameCell({ payee }: PayeeNameCellProperties) {
  return (
    <Flex gap="0 8px" align="center" wrap>
      <Link to={searchLink(getClause('payee', payee.name))} className="category-link">
        {payee.name}
      </Link>
      {payee.renamedFrom > 0 && (
        <Tag color="purple">{payee.renamedFrom === 1 ? 'A rule renames' : `${String(payee.renamedFrom)} rules rename`} to this</Tag>
      )}
    </Flex>
  );
}
