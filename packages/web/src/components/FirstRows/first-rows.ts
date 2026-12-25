export interface FirstRowsInput<T> {
  readonly items: readonly T[];
  readonly count: number;
  readonly rowsIn?: (item: T) => number;
}

const oneRow = () => 1;

export function firstRows<T>({ items, count, rowsIn = oneRow }: FirstRowsInput<T>): readonly T[] {
  let rows = 0;
  let taken = 0;
  for (const item of items) {
    if (rows >= count) {
      break;
    }
    rows += rowsIn(item);
    taken += 1;
  }
  return items.slice(0, taken);
}
