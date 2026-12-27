import { useAccounts } from '#src/queries/use-queries.ts';

export const useCanAdd = () => (useAccounts().data ?? []).length > 0;

export const useHasNoAccounts = () => useAccounts().data?.length === 0;
