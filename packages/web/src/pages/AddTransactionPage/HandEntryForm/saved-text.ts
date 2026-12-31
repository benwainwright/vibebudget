interface SavedEntry {
  pending?: boolean;
  awaitingBank?: boolean;
  source: string;
}

export function describeSavedText({ pending, awaitingBank, source }: SavedEntry): string {
  if (pending === true) {
    return 'Added, and paired with the bank’s pending payment';
  }
  if (awaitingBank === true) {
    return 'Added. It waits on the home page until the bank’s transaction pairs with it.';
  }
  return source === 'bank' ? 'Added, and paired with the bank’s transaction' : 'Added';
}
