import type { TestApp } from './test-app.ts';

export async function approveMonzo({ call, monzoMock }: Pick<TestApp, 'call' | 'monzoMock'>) {
  const { link } = await call.body('POST', '/bank/links', {
    redirectOrigin: 'http://localhost:5173',
  });
  const url = new URL(link);
  const signedIn = await monzoMock.request(`${url.pathname}${url.search}`);
  const { searchParams } = new URL(signedIn.headers.get('location') ?? '');
  const complete = `/bank/links/${searchParams.get('state') ?? ''}/complete` as const;
  return { complete, code: searchParams.get('code') };
}

export async function linkMonzo(testApp: Pick<TestApp, 'call' | 'monzoMock'>): Promise<string> {
  const { complete, code } = await approveMonzo(testApp);
  await testApp.call('POST', complete, { code });
  const { accountIds } = await testApp.call.body('POST', complete, { code });
  return accountIds[0]!;
}
