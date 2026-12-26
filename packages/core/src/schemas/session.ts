import { z } from 'zod';

export const sessionOwnerSchema = z.object({ sub: z.string() });
