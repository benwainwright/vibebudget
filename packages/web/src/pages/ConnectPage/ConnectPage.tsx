import { FormPage } from '#src/components/core/FormPage.tsx';
import { hasText } from '@budget/core';
import { Notice } from '#src/components/core/Notice.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import { AllowApp } from './AllowApp.tsx';
import { useConnectPage } from './useConnectPage.ts';

export function ConnectPage() {
  const { app, problem, canChange, setCanChange, answer } = useConnectPage();
  return (
    <FormPage>
      <PageHeader title="Connect an app" />
      {hasText(problem) && (
        <Notice type="error" title="This app can’t connect" description={problem} />
      )}
      {!hasText(problem) && !app && <Loading />}
      {app && (
        <AllowApp app={app} canChange={canChange} setCanChange={setCanChange} answer={answer} />
      )}
    </FormPage>
  );
}
