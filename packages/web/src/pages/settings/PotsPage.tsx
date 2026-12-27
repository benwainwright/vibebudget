import { FormPage } from '#src/components/FormPage.tsx';
import { PageHeader } from '#src/components/PageHeader/PageHeader.tsx';
import { PotsPanel } from '#src/components/PotsPanel/PotsPanel.tsx';

export function PotsPage() {
  return (
    <FormPage>
      <PageHeader title="Monzo pots" />
      <PotsPanel />
    </FormPage>
  );
}
