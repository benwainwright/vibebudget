import { nameTip } from '#src/lib/tip.ts';
import { EditOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import styles from './BudgetView.module.css';
import type { BudgetView } from './useBudgetView.ts';

type ArrangeButtonProperties = Readonly<Pick<BudgetView, 'isArranging' | 'setIsArranging'>>;

export function ArrangeButton({ isArranging, setIsArranging }: ArrangeButtonProperties) {
  return (
    <Button
      className={String(styles['arrange'])}
      type={isArranging ? 'primary' : 'default'}
      icon={<EditOutlined aria-hidden />}
      {...nameTip('Move and edit categories')}
      aria-pressed={isArranging}
      onClick={() => {
        setIsArranging(!isArranging);
      }}
    />
  );
}
