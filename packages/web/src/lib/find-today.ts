import { toIsoDate, type IsoDate } from '@budget/core';

export const findToday = (): IsoDate => toIsoDate(new Date());
