import { idParam, monthParam } from '../context.ts';

export const categoryMonthParam = monthParam.extend(idParam.shape);
