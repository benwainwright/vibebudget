import { FormPage } from '#src/components/core/FormPage.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Card } from 'antd';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import { SwitchField } from '#src/components/core/SwitchField.tsx';
import { useAutoBudgetPage } from './useAutoBudgetPage.ts';

export function AutoBudgetPage() {
  const { isOn, error, switchTo, saving } = useAutoBudgetPage();
  return (
    <FormPage>
      <PageHeader title="Auto budget" />
      <Card>
        <SwitchField
          label="Auto budget by itself"
          description="When income arrives, on the 1st of each month, or when a synced transaction leaves a category overfunded. Changes you make don’t set it off."
          checked={isOn}
          saving={saving}
          onChange={switchTo}
        />
      </Card>
      {error && <LoadFailed what="the auto budget setting" />}
    </FormPage>
  );
}
