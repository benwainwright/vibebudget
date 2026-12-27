import { Typography } from 'antd';
import { Link } from 'react-router';

export function AutoBudgetNote() {
  return (
    <Typography.Paragraph style={{ margin: 0 }}>
      Auto budget runs when you press it on the budget, and, if that’s switched on in{' '}
      <Link to="/settings/auto-budget">Settings</Link>, when income comes in, on the 1st of each
      month, or when a synced transaction leaves a category overfunded. It first takes back what
      overfunded categories can spare, then covers overspending. Then, one pay period at a time, it
      funds each scheduled payment before it’s due, and then that month’s targets and any due before
      the next pay day, until the money runs out.
    </Typography.Paragraph>
  );
}
