import { toIsoDate } from '@budget/core';
import { type Context, Hono } from 'hono';
import { parseExport } from '../data-transfer/index.ts';
import { BadRequestError } from '../errors.ts';
import type { AppContext } from './context.ts';
import { uploadedText } from './upload.ts';
import { HttpStatus } from '../http-status.ts';

async function uploadedExport(request: Context): Promise<string> {
  try {
    return await uploadedText(request);
  } catch {
    throw new BadRequestError('The file couldn’t be unpacked. Choose the file the export made.');
  }
}

export function dataRoutes({ repository, now }: AppContext) {
  return new Hono()
    .get('/export', async (request) =>
      request.json(await repository.copies.exportAll(now()), HttpStatus.Ok, {
        'content-disposition': `attachment; filename="budget-${toIsoDate(now())}.json"`,
      }),
    )

    .post('/import', async (request) => {
      return request.json(await repository.copies.importAll(parseExport(await uploadedExport(request))), HttpStatus.Ok);
    });
}
