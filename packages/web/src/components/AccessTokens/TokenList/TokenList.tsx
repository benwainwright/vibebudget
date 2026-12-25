import { Flex } from 'antd';
import { TokenRow } from '../TokenRow/TokenRow.tsx';
import type { useAccessTokens } from '../useAccessTokens.ts';

type TokenListProperties = Readonly<Pick<ReturnType<typeof useAccessTokens>, 'tokens' | 'revoke'>>;

export function TokenList({ tokens, revoke }: TokenListProperties) {
  return (
    tokens.data &&
    tokens.data.length > 0 && (
      <Flex vertical gap={12} role="list" aria-label="Access tokens">
        {tokens.data.map((token) => (
          <TokenRow
            key={token.id}
            token={token}
            onRevoke={() => {
              revoke.mutate(token);
            }}
          />
        ))}
      </Flex>
    )
  );
}
