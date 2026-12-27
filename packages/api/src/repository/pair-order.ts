interface InAccount {
  accountId: string;
}

export const SHOWN_PAIR_OPTIONS = 20;

export const sameAccountFirst = ({
  typed,
  first,
  second,
}: {
  typed: InAccount;
  first: InAccount;
  second: InAccount;
}): number =>
  Number(second.accountId === typed.accountId) - Number(first.accountId === typed.accountId);
