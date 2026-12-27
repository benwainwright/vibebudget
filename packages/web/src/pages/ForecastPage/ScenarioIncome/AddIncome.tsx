import { Button } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { blankPayment } from '#src/pages/ForecastPage/scenario/scenario.ts';
import { INCOME_CATEGORY_ID } from '@budget/core';
import type { useScenarioIncome } from './useScenarioIncome.ts';

type AddIncomeProperties = Readonly<Pick<ReturnType<typeof useScenarioIncome>, 'edit' | 'today'>>;

export function AddIncome({ edit, today }: AddIncomeProperties) {
  return (
    <Button
      size="small"
      icon={<PlusOutlined aria-hidden />}
      onClick={() => {
        edit({
          payment: blankPayment({ date: today, categoryId: INCOME_CATEGORY_ID }),
          replaces: null,
        });
      }}
    >
      Add income
    </Button>
  );
}
