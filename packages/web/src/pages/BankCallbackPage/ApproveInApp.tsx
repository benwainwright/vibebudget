import { requirePresent } from '@budget/core';
import { Flex, Typography, Button } from 'antd';
import { Notice } from '#src/components/core/Notice.tsx';
import type { useBankCallbackPage } from './useBankCallbackPage.ts';

interface ApproveInAppProperties extends Pick<ReturnType<typeof useBankCallbackPage>, 'complete' | 'reference'> {
  readonly state: { readonly status: 'approve'; readonly message: string };
}

export function ApproveInApp({ complete, reference, state }: Readonly<ApproveInAppProperties>) {
  return (
    <Notice
      kind="news"
      type="info"
      title="Approve access in the Monzo app"
      description={
        <Flex vertical gap={8} align="flex-start">
          <Typography.Text>{state.message}</Typography.Text>
          <Button
            type="primary"
            onClick={() => {
              void complete(requirePresent(reference));
            }}
          >
            Continue
          </Button>
        </Flex>
      }
    />
  );
}
