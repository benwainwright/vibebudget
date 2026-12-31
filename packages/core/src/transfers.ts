import { TRANSFER_CATEGORY_ID, TRANSFER_PAYEE } from './types.ts';

interface Named {
  payee: string;
  originalPayee?: string;
}

export const getOriginalPayee = ({ payee, originalPayee: original = payee }: Named): string => original;

export function withShownPayee<Value extends Named & { categoryId: string | null }>(item: Value): Value {
  if (item.categoryId === TRANSFER_CATEGORY_ID) {
    return { ...item, payee: TRANSFER_PAYEE, originalPayee: getOriginalPayee(item) };
  }
  const shown = { ...item, payee: getOriginalPayee(item) };
  delete shown.originalPayee;
  return shown;
}
