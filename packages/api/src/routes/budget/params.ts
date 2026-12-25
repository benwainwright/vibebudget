import { idParam, monthParam } from '../context.ts';

/** One category in one month. */
export const categoryMonthParam = monthParam.extend(idParam.shape);
