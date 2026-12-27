import type { QueryClient } from '@tanstack/react-query';

export const afterEveryChange = (queryClient: QueryClient, react: () => void): (() => void) =>
  queryClient.getMutationCache().subscribe((event) => {
    if (
      event.type === 'updated' &&
      event.action.type === 'success' &&
      queryClient.isMutating() === 0
    ) {
      react();
    }
  });
