import { hasText } from '@budget/core';
import { Typography } from 'antd';
import { Notice } from '#src/components/core/Notice.tsx';
import type { useAccessTokens } from './useAccessTokens.ts';

type NewTokenProperties = Readonly<Pick<ReturnType<typeof useAccessTokens>, 'made' | 'setMade'>>;

export function NewToken({ made, setMade }: NewTokenProperties) {
  return (
    hasText(made) && (
      <Notice
        kind="news"
        type="success"
        title="Copy your new token now. It won’t be shown again."
        description={
          <Typography.Text
            code
            copyable={{ text: made }}
            data-testid="new-token"
            style={{ wordBreak: 'break-all' }}
          >
            {made}
          </Typography.Text>
        }
        closable={{
          onClose: () => {
            setMade(null);
          },
        }}
      />
    )
  );
}
