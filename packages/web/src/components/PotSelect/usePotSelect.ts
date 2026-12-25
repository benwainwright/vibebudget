import { useAccounts } from '../../queries/use-queries.ts';

export function usePotSelect() {
  const spent = new Set(
    useAccounts()
      .data?.filter((account) => account.pot?.spentOn)
      .map((account) => account.pot?.potId),
  );
  return { spent };
}
