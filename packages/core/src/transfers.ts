import { TRANSFER_CATEGORY_ID, TRANSFER_PAYEE } from './types.ts';

interface Named {
  payee: string;
  originalPayee?: string;
}

/** The name a transaction came with, which a transfer doesn't show as its payee. Rules and schedules go by it. */
export const originalPayee = ({ payee, originalPayee: original }: Named): string => original ?? payee;

/** Gives a transfer the payee all transfers have, and anything that isn't one (any more) its own. */
export function withShownPayee<T extends Named & { categoryId: string | null }>(item: T): T {
  const { originalPayee: _, ...rest } = item;
  const own = originalPayee(item);
  return (item.categoryId === TRANSFER_CATEGORY_ID ? { ...rest, payee: TRANSFER_PAYEE, originalPayee: own } : { ...rest, payee: own }) as T;
}
