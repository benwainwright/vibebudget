import { FormPage } from '#src/components/core/FormPage.tsx';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import { PotsPanel } from '#src/components/features/settings/PotsPanel/PotsPanel.tsx';

export function PotsPage() {
  return (
    <FormPage>
      <PageHeader title="Monzo pots" />
      <PotsPanel />
    </FormPage>
  );
}
