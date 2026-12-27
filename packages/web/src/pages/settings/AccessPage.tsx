import { FormPage } from '#src/components/FormPage.tsx';
import { PageHeader } from '#src/components/PageHeader/PageHeader.tsx';
import { ConnectClaude } from '#src/components/ConnectClaude.tsx';
import { AccessTokens } from '#src/components/AccessTokens/AccessTokens.tsx';

export function AccessPage() {
  return (
    <FormPage>
      <PageHeader title="Access from other programs" />
      <ConnectClaude />
      <AccessTokens />
    </FormPage>
  );
}
