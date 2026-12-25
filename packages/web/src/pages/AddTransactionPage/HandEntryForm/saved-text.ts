import { hasText } from '@budget/core';
interface SavedEntry {
  pendingImportId?: string;
  awaitingBank?: boolean;
  source: string;
}

export function savedText({ pendingImportId, awaitingBank, source }: SavedEntry): string {
  if (hasText(pendingImportId)) {
    return 'Added, and paired with a payment the bank hasn’t settled yet. It counts once the payment settles.';
  }
  if (awaitingBank === true) {
    return 'Added. It waits on the home page until the bank’s transaction pairs with it.';
  }
  return source === 'bank' ? 'Added, and paired with the bank’s transaction' : 'Added';
}
