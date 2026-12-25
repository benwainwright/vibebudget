interface InAccount {
  accountId: string;
}

/** How many of the transactions one typed in could be are shown. */
export const SHOWN_PAIR_OPTIONS = 20;

/** Sorts what's in the account it was typed into before anything in another. */
export const sameAccountFirst = (typed: InAccount, a: InAccount, b: InAccount): number =>
  Number(b.accountId === typed.accountId) - Number(a.accountId === typed.accountId);
