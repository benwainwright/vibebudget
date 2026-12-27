import { type Query, useIsFetching, useQueryClient } from '@tanstack/react-query';

const hasFailed = (query: Query) => query.state.status === 'error';

export function useTryAgain() {
  const client = useQueryClient();
  const tryAgain = () => {
    void client.refetchQueries({ type: 'active', predicate: hasFailed });
  };
  return { isTrying: useIsFetching({ type: 'active', predicate: hasFailed }) > 0, tryAgain };
}
