import { declareResponseEtag } from '#src/app/answer-not-modified.ts';
import { type Context, Hono } from 'hono';
import { parseExport } from '#src/data-transfer/parse-export.ts';
import { BadRequestError } from '#src/errors.ts';
import type { AppContext } from './context.ts';
import { readUploadedText } from './upload.ts';
import { HttpStatus } from '#src/http-status.ts';

async function readUploadedExport(request: Context): Promise<string> {
  try {
    return await readUploadedText(request);
  } catch {
    throw new BadRequestError('The file couldn’t be unpacked. Choose the file the export made.');
  }
}

export function createDataRoutes({ repository, withData, readNow: now, readToday: today }: AppContext) {
  return new Hono()
    .get('/export', declareResponseEtag, async (request) =>
      request.json(await repository.copies.exportAll(now()), HttpStatus.Ok, {
        'content-disposition': `attachment; filename="budget-${today()}.json"`,
      }),
    )

    .post('/import', withData({ write: ['copies'] }), async (request) => {
      const file = parseExport(await readUploadedExport(request));
      return request.json(await request.var.data.copies.importAll(file), HttpStatus.Ok);
    });
}
