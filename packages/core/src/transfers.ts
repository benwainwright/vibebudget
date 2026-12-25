import { TRANSFER_CATEGORY_ID, TRANSFER_PAYEE } from './types.ts';

interface Named {
  payee: string;
  originalPayee?: string;
}

export const originalPayee = ({ payee, originalPayee: original }: Named): string => original ?? payee;

export function withShownPayee<T extends Named & { categoryId: string | null }>(item: T): T {
  const { originalPayee: _, ...rest } = item;
  const own = originalPayee(item);
  return (item.categoryId === TRANSFER_CATEGORY_ID ? { ...rest, payee: TRANSFER_PAYEE, originalPayee: own } : { ...rest, payee: own }) as T;
}
