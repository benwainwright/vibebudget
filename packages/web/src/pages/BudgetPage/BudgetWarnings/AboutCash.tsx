import { Link } from 'react-router';
import { useCashAccounts } from '#src/budget/useCashAccounts.ts';

export function AboutCash() {
  const accounts = useCashAccounts();
  return (
    <>
      This is what your cash accounts hold. Categories and Ready to Assign only count money in the bank, as cash can’t pay for anything by
      card. What you pay in cash comes out of this, not out of what’s available in its category.
      {accounts.map(({ id, name }) => (
        <div key={id}>
          <Link to={`/transactions?accountId=${id}`}>Go to {name}</Link>
        </div>
      ))}
    </>
  );
}
