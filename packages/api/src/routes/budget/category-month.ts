import { idParameter, monthParameter } from '../context.ts';

export const categoryMonthParameter = monthParameter.extend(idParameter.shape);
