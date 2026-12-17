import { toIsoDate } from '@budget/core';
import { Hono } from 'hono';
import { gunzipSync } from 'node:zlib';
import { parseExport } from '../data-transfer.ts';
import { BadRequestError } from '../errors.ts';
import { type AppContext } from './context.ts';

/** Moving data between copies of the app. */
export function dataRoutes({ repository, now }: AppContext) {
  return (
    new Hono()
      .get('/export', async (c) =>
        c.json(await repository.exportAll(now()), 200, {
          'content-disposition': `attachment; filename="budget-${toIsoDate(now())}.json"`,
        }),
      )

      /** Replaces everything with an export file, sent as JSON or gzipped JSON. */
      .post('/import', async (c) => {
        const raw = Buffer.from(await c.req.arrayBuffer());
        let text: string;
        try {
          text = c.req.header('content-type') === 'application/gzip' ? gunzipSync(raw).toString('utf8') : raw.toString('utf8');
        } catch {
          throw new BadRequestError('The file couldn’t be unpacked. Choose the file the export made.');
        }
        return c.json(await repository.importAll(parseExport(text)), 200);
      })
  );
}
