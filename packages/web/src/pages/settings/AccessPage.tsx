import { FormPage } from '#src/components/core/FormPage.tsx';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import { ConnectClaude } from '#src/components/features/settings/ConnectClaude.tsx';
import { AccessTokens } from '#src/components/features/settings/AccessTokens/AccessTokens.tsx';

export function AccessPage() {
  return (
    <FormPage>
      <PageHeader title="Access from other programs" />
      <ConnectClaude />
      <AccessTokens />
    </FormPage>
  );
}
