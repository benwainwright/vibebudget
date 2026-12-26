import { hasText } from '@budget/core';
import { Alert, Flex } from 'antd';
import { Loading } from '#src/components/Loading.tsx';
import { PageHeader } from '#src/components/PageHeader/PageHeader.tsx';
import { AllowApp } from './AllowApp.tsx';
import { useConnectPage } from './useConnectPage.ts';

export function ConnectPage() {
  const { app, problem, canChange, setCanChange, answer } = useConnectPage();
  return (
    <Flex vertical gap={16} style={{ maxWidth: 520 }}>
      <PageHeader title="Connect an app" />
      {hasText(problem) && <Alert type="error" title="This app can’t connect" description={problem} />}
      {!hasText(problem) && !app && <Loading />}
      {app && <AllowApp app={app} canChange={canChange} setCanChange={setCanChange} answer={answer} />}
    </Flex>
  );
}
