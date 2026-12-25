import { z } from 'zod';
import { DASHBOARD_SECTIONS } from '#src/types.ts';
import { idSchema, MAX_LISTED_IDS } from './fields.ts';

const dashboardSection = z.enum(DASHBOARD_SECTIONS);

export const dashboardLayoutSchema = z.object({
  order: z.array(dashboardSection).max(DASHBOARD_SECTIONS.length),
  hidden: z.array(dashboardSection).max(DASHBOARD_SECTIONS.length),
  categories: z.array(idSchema).max(MAX_LISTED_IDS),
});
