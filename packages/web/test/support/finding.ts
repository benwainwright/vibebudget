import { buildQueries, queryAllByAttribute, type Matcher } from '@testing-library/react';

export const [queryByTip, , getByTip, , findByTip] = buildQueries(
  (container: HTMLElement, tip: Matcher) => queryAllByAttribute('data-tip', container, tip),
  (_container, tip) => `Found more than one element with the tip ${String(tip)}`,
  (_container, tip) => `Unable to find an element with the tip ${String(tip)}`,
);

export const cellsIn = (part: HTMLElement) => [
  ...part.querySelectorAll<HTMLElement>('td, th[scope="row"]'),
];
