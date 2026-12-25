import { idParameter, monthParameter } from '#src/routes/context.ts';

export const categoryMonthParameter = monthParameter.extend(idParameter.shape);
