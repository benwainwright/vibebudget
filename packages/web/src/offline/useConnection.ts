import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { watchConnection } from './connection.ts';
import { watchWhatIsHeard } from './heard.ts';

export function useConnection(isSignedIn: boolean) {
  const queryClient = useQueryClient();
  useEffect(() => watchWhatIsHeard(queryClient), [queryClient]);
  useEffect(
    () => (isSignedIn ? watchConnection(queryClient) : undefined),
    [isSignedIn, queryClient],
  );
}
