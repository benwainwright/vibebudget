import { usePayees } from '#src/queries/use-queries.ts';

export function usePayeeField() {
  const payees = usePayees();
  return { payees };
}
