import { Typography } from 'antd';
import { Link } from 'react-router';
import { HowThisWorks } from '#src/components/core/HowThisWorks/HowThisWorks.tsx';

export function PayeesNote() {
  return (
    <HowThisWorks>
      Choose a payee to rename it, or several that are really the same one to merge them. Their transactions get the new name, and a rule
      renames future ones as they arrive. You can change those rules in <Link to="/settings/rules">Rules</Link>. Tag payees to find or
      categorise all of a kind, as in <Typography.Text code>set category = Social where payee.tag = bar</Typography.Text>.
    </HowThisWorks>
  );
}
