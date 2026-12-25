import { LinkedNote } from './LinkedNote/LinkedNote.tsx';
import { ApproveInApp } from './ApproveInApp/ApproveInApp.tsx';
import { Link } from 'react-router';

import { Flex, Spin, Typography, Alert } from 'antd';
import { PageHeader } from '../../components/PageHeader/PageHeader.tsx';
import { useBankCallbackPage } from './useBankCallbackPage.ts';

export interface InitialStateInput {
  reference: string | null;
  error: string | null;
  description: string | null;
}

export function BankCallbackPage() {
  const { reference, state, complete } = useBankCallbackPage();

  return (
    <Flex vertical gap={16} style={{ maxWidth: 520 }}>
      <PageHeader title="Linking Monzo" />
      {state.status === 'working' && (
        <Flex gap={12} align="center">
          <Spin size="small" />
          <Typography.Text>Importing your accounts and transactions…</Typography.Text>
        </Flex>
      )}
      {state.status === 'approve' && <ApproveInApp complete={complete} reference={reference} state={state} />}
      {state.status === 'done' && <LinkedNote state={state} />}
      {state.status === 'failed' && <Alert type="error" title="Linking failed" description={state.message} />}
      {(state.status === 'done' || state.status === 'failed') && (
        <div>
          <Link to="/accounts">Go to accounts</Link>
        </div>
      )}
    </Flex>
  );
}
