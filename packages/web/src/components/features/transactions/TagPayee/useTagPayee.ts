import { listTagsOf } from '#src/components/domain/payees/PayeeTags/tags-of.ts';
import { usePayees } from '#src/queries/use-queries.ts';

export function useTagPayee(name: string | null) {
  const { data: payees = [] } = usePayees();
  return { payee: payees.find((payee) => payee.name === name), known: listTagsOf(payees) };
}
