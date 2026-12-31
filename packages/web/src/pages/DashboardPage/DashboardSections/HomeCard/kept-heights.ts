import type { DashboardSection } from '@budget/core';

export type HomeColumns = 'one' | 'two';

interface CardPlace {
  readonly columns: HomeColumns;
  readonly id: DashboardSection;
}

const getKeyOf = ({ columns, id }: CardPlace) => `budget.last.home-card.${columns}.${id}`;

export const computeKeptHeight = (place: CardPlace): number => Number(localStorage.getItem(getKeyOf(place)));

export function keepHeight(place: CardPlace, height: number) {
  localStorage.setItem(getKeyOf(place), String(height));
}
