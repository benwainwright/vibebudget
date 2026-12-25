import { Typography } from 'antd';
import { Link } from 'react-router';
import { Muted } from '../../../components/Muted.tsx';

export function PayeesNote() {
  return (
    <Muted>
      Choose payees that are really the same one and merge them. Their transactions get one name, and rules rename future ones as they
      arrive. You can change those rules in <Link to="/settings/rules">Rules</Link>. Tag payees to find or categorise all of a kind, as in{' '}
      <Typography.Text code>set category = Social where payee.tag = bar</Typography.Text>.
    </Muted>
  );
}
