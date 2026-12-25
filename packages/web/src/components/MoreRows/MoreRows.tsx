import { Button, Flex } from 'antd';
import { useLoadWhenNear } from './useLoadWhenNear.ts';

export interface MoreRowsProperties {
  readonly more: boolean;
  readonly loading?: boolean;
  readonly onMore: () => void;
}

export function MoreRows({ more, loading = false, onMore }: MoreRowsProperties) {
  const sentinel = useLoadWhenNear({ more, loading, onMore });
  if (!more) {
    return null;
  }
  return (
    <Flex justify="center" ref={sentinel}>
      <Button loading={loading} onClick={onMore}>
        Load more
      </Button>
    </Flex>
  );
}
