import type { DefaultOptionType } from 'antd/es/select';

type Compared = [first: DefaultOptionType, second: DefaultOptionType, search: { searchValue: string }];

export const compareTypedFirst = (...[first, second, { searchValue }]: Compared) =>
  Number(second.value === searchValue) - Number(first.value === searchValue);
