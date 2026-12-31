import { FilterOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { addTip } from '#src/lib/tip.ts';
import type { BudgetView } from './useBudgetView.ts';

type FundedButtonProperties = Readonly<Pick<BudgetView, 'isFundedOnly' | 'setIsFundedOnly'>>;

export function FundedButton({ isFundedOnly, setIsFundedOnly }: FundedButtonProperties) {
  return (
    <Button
      type={isFundedOnly ? 'primary' : 'default'}
      icon={<FilterOutlined aria-hidden />}
      {...addTip('Shows only categories with money available')}
      aria-pressed={isFundedOnly}
      onClick={() => {
        setIsFundedOnly(!isFundedOnly);
      }}
    >
      Funded
    </Button>
  );
}
