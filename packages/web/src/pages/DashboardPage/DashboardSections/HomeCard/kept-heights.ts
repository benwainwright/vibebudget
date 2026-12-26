import type { DashboardSection } from '@budget/core';

export type HomeColumns = 'one' | 'two';

interface CardPlace {
  readonly columns: HomeColumns;
  readonly id: DashboardSection;
}

const keyOf = ({ columns, id }: CardPlace) => `budget.last.home-card.${columns}.${id}`;

export const keptHeight = (place: CardPlace): number => Number(localStorage.getItem(keyOf(place)));

export function keepHeight(place: CardPlace, height: number) {
  localStorage.setItem(keyOf(place), String(height));
}
