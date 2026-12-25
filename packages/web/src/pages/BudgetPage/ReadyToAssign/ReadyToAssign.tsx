import { Card, Typography } from 'antd';
import { money } from '../../../lib/format.ts';
import { Muted } from '../../../components/Muted/Muted.tsx';

export function ReadyToAssign({ amount }: { amount: number }) {
  const type = amount > 0 ? 'success' : amount < 0 ? 'danger' : 'secondary';
  const background = amount > 0 ? '#f6ffed' : amount < 0 ? '#fff5f5' : '#f5f5f5';
  const caption = amount > 0 ? 'Give these pounds a job' : amount < 0 ? 'You have assigned more than you have' : 'All money assigned';
  return (
    <Card size="small" style={{ background }} className="ready-to-assign" data-testid="ready-to-assign">
      <Typography.Text type={type} strong style={{ fontSize: 20, display: 'block' }}>
        {money(amount)}
      </Typography.Text>
      <Typography.Text strong style={{ display: 'block' }}>
        Ready to Assign
      </Typography.Text>
      <Muted small>{caption}</Muted>
    </Card>
  );
}
