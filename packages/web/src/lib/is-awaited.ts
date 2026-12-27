import type { UseQueryResult } from '@tanstack/react-query';

type Answering = Pick<UseQueryResult, 'isPending' | 'errorUpdateCount'>;

export const isAwaited = ({ isPending, errorUpdateCount }: Answering): boolean =>
  isPending && errorUpdateCount === 0;
