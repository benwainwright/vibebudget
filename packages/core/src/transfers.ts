import { TRANSFER_CATEGORY_ID, TRANSFER_PAYEE } from './types.ts';

interface Named {
  payee: string;
  originalPayee?: string;
}

export const originalPayee = ({ payee, originalPayee: original = payee }: Named): string => original;

export function withShownPayee<T extends Named & { categoryId: string | null }>(item: T): T {
  if (item.categoryId === TRANSFER_CATEGORY_ID) {
    return { ...item, payee: TRANSFER_PAYEE, originalPayee: originalPayee(item) };
  }
  const { originalPayee: own = item.payee, ...rest } = item;
  return { ...rest, payee: own } as unknown as T;
}
