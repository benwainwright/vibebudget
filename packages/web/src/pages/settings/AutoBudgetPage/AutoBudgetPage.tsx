import { LoadFailed } from '#src/components/LoadFailed/LoadFailed.tsx';
import { Card, Flex } from 'antd';
import { PageHeader } from '#src/components/PageHeader/PageHeader.tsx';
import { SwitchField } from '#src/components/SwitchField.tsx';
import { useAutoBudgetPage } from './useAutoBudgetPage.ts';

export function AutoBudgetPage() {
  const { isOn, error, switchTo } = useAutoBudgetPage();
  return (
    <Flex vertical gap={16} style={{ maxWidth: 720 }}>
      <PageHeader title="Auto budget" />
      <Card>
        <SwitchField
          label="Auto budget by itself"
          description="When income arrives, on the 1st of each month, or when a synced transaction leaves a category overfunded. Changes you make don’t set it off."
          checked={isOn}
          onChange={switchTo}
        />
      </Card>
      {error && <LoadFailed what="the auto budget setting" />}
    </Flex>
  );
}
