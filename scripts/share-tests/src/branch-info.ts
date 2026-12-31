import { z } from 'zod';

const point = z.object({ line: z.number(), column: z.number() });
export const range = z.object({ start: point, end: point });
const unknownPoint = z.strictObject({});
const implicit = z.object({ start: unknownPoint, end: unknownPoint });
export const branchInfo = z
  .object({
    type: z.string(),
    loc: range,
    locations: z.array(z.union([range, implicit])),
    line: z.number(),
  })
  .transform(({ locations, ...branch }) => ({
    ...branch,
    locations: locations.map(
      (location) =>
        range.safeParse(location).data ?? {
          start: branch.loc.end,
          end: branch.loc.end,
        },
    ),
  }));
