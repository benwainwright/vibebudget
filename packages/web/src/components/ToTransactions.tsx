import { Button } from 'antd';
import { Link } from 'react-router';

export function ToTransactions() {
  return (
    <Link to="/transactions">
      <Button tabIndex={-1}>Go to Transactions</Button>
    </Link>
  );
}
