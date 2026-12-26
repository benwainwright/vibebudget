import { z } from 'zod';
import { TRANSACTION_COLUMNS } from '#src/types.ts';

const transactionColumn = z.enum(TRANSACTION_COLUMNS);

export const columnChoiceSchema = z.object({
  hidden: z.array(transactionColumn),
  widths: z.partialRecord(transactionColumn, z.number().positive()),
});
