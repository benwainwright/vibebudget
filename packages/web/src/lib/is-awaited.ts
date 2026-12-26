import type { UseQueryResult } from '@tanstack/react-query';

type Answering = Pick<UseQueryResult, 'isPending' | 'failureCount'>;

export const isAwaited = ({ isPending, failureCount }: Answering): boolean => isPending && failureCount === 0;
