import { FormPage } from '#src/components/core/FormPage.tsx';
import { LinkedNote } from './LinkedNote.tsx';
import { ApproveInApp } from './ApproveInApp.tsx';
import { Link } from 'react-router';

import { Notice } from '#src/components/core/Notice.tsx';
import { Working } from '#src/components/core/Working.tsx';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import { useBankCallbackPage } from './useBankCallbackPage.ts';

export interface InitialStateInput {
  reference: string | null;
  error: string | null;
  description: string | null;
}

export function BankCallbackPage() {
  const { reference, state, complete } = useBankCallbackPage();

  return (
    <FormPage>
      <PageHeader title="Linking Monzo" />
      {state.status === 'working' && <Working>Importing your accounts and transactions…</Working>}
      {state.status === 'approve' && (
        <ApproveInApp complete={complete} reference={reference} state={state} />
      )}
      {state.status === 'done' && <LinkedNote state={state} />}
      {state.status === 'failed' && (
        <Notice type="error" title="Linking failed" description={state.message} />
      )}
      {(state.status === 'done' || state.status === 'failed') && (
        <div>
          <Link to="/settings/accounts">Go to accounts</Link>
        </div>
      )}
    </FormPage>
  );
}
