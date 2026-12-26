import { shortMonth } from '#src/lib/format.ts';

interface MonthHeadsProperties {
  readonly months: readonly string[];
}

export function MonthHeads({ months }: MonthHeadsProperties) {
  return months.map((month) => (
    <th key={month} className="num" data-newest={month === months.at(-1)}>
      {shortMonth(month)}
    </th>
  ));
}
