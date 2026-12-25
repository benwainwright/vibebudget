/** One of those that arrived, and the one already waiting that it turned out to be. */
export interface Claim<Arrival, Waiting> {
  transaction: Arrival;
  row: Waiting;
}

/** Pairs each that arrived with one that waits for it, none of them twice, and says which are left. */
export function claimEach<Arrival, Waiting>(
  arrived: readonly Arrival[],
  waiting: readonly Waiting[],
  findMatch: (transaction: Arrival, waiting: readonly Waiting[]) => Waiting | undefined,
): { claimed: Claim<Arrival, Waiting>[]; rest: Arrival[] } {
  const claimed: Claim<Arrival, Waiting>[] = [];
  const rest: Arrival[] = [];
  let left = waiting;
  for (const transaction of arrived) {
    const row = findMatch(transaction, left);
    if (row) {
      claimed.push({ transaction, row });
      left = left.filter((candidate) => candidate !== row);
    } else rest.push(transaction);
  }
  return { claimed, rest };
}
