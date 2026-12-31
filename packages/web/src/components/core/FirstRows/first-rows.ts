export interface FirstRowsInput<Value> {
  readonly items: readonly Value[];
  readonly count: number;
  readonly rowsIn?: (item: Value) => number;
}

const computeOneRow = () => 1;

export function listFirstRows<Value>({ items, count, rowsIn = computeOneRow }: FirstRowsInput<Value>): readonly Value[] {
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
