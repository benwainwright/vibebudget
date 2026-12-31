import { Button, Flex } from 'antd';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { useLoadWhenNear } from './useLoadWhenNear.ts';

export interface MoreRowsProperties {
  readonly more: boolean;
  readonly loading?: boolean;
  readonly hasFailed?: boolean;
  readonly onMore: () => void;
}

export function MoreRows({ more, loading = false, hasFailed = false, onMore }: MoreRowsProperties) {
  const sentinel = useLoadWhenNear({ more, loading, onMore });
  if (!more) {
    return null;
  }
  if (hasFailed) {
    return <LoadFailed what="any more" />;
  }
  return (
    <Flex justify="center" ref={sentinel}>
      <Button loading={loading} onClick={onMore}>
        Load more
      </Button>
    </Flex>
  );
}
