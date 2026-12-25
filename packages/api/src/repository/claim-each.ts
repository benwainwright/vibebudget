export interface Claim<Arrival, Waiting> {
  transaction: Arrival;
  row: Waiting;
}

export function claimEach<Arrival, Waiting>({
  arrived,
  waiting,
  findMatch,
}: {
  arrived: readonly Arrival[];
  waiting: readonly Waiting[];
  findMatch: (transaction: Arrival, waiting: readonly Waiting[]) => Waiting | undefined;
}): { claimed: Claim<Arrival, Waiting>[]; rest: Arrival[] } {
  const claimed: Claim<Arrival, Waiting>[] = [];
  const rest: Arrival[] = [];
  let left = waiting;
  for (const transaction of arrived) {
    const row = findMatch(transaction, left);
    if (row === undefined) {
      rest.push(transaction);
    } else {
      claimed.push({ transaction, row });
      left = left.filter((candidate) => candidate !== row);
    }
  }
  return { claimed, rest };
}
