import { toIsoDate } from '@budget/core';
import { type Context, Hono } from 'hono';
import { parseExport } from '../data-transfer/index.ts';
import { BadRequestError } from '../errors.ts';
import type { AppContext } from './context.ts';
import { uploadedText } from './upload.ts';
import { HttpStatus } from '../http-status.ts';

async function uploadedExport(c: Context): Promise<string> {
  try {
    return await uploadedText(c);
  } catch {
    throw new BadRequestError('The file couldn’t be unpacked. Choose the file the export made.');
  }
}

/** Moving data between copies of the app. */
export function dataRoutes({ repository, now }: AppContext) {
  return (
    new Hono()
      .get('/export', async (c) =>
        c.json(await repository.copies.exportAll(now()), HttpStatus.Ok, {
          'content-disposition': `attachment; filename="budget-${toIsoDate(now())}.json"`,
        }),
      )

      /** Replaces everything with an export file, sent as JSON or gzipped JSON. */
      .post('/import', async (c) => {
        return c.json(await repository.copies.importAll(parseExport(await uploadedExport(c))), HttpStatus.Ok);
      })
  );
}
