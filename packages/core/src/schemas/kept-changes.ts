import { z } from 'zod';

export const keptChangeSchema = z.object({
  id: z.string(),
  method: z.string(),
  path: z.string(),
  body: z.record(z.string(), z.unknown()).optional(),
  was: z.unknown().optional(),
  makes: z.string().optional(),
  label: z.string(),
  at: z.number(),
  tries: z.number(),
  trouble: z.object({ message: z.string(), isClash: z.boolean() }).optional(),
});

export const keptChangesSchema = z.array(keptChangeSchema);

export type KeptChange = z.infer<typeof keptChangeSchema>;

export const heardTimesSchema = z.record(z.string(), z.number());
