import { responseEtag } from '#src/app/answer-not-modified.ts';
import { type Context, Hono } from 'hono';
import { parseExport } from '#src/data-transfer/parse-export.ts';
import { BadRequestError } from '#src/errors.ts';
import type { AppContext } from './context.ts';
import { uploadedText } from './upload.ts';
import { HttpStatus } from '#src/http-status.ts';

async function uploadedExport(request: Context): Promise<string> {
  try {
    return await uploadedText(request);
  } catch {
    throw new BadRequestError('The file couldn’t be unpacked. Choose the file the export made.');
  }
}

export function dataRoutes({ repository, now, today }: AppContext) {
  return new Hono()
    .get('/export', responseEtag, async (request) =>
      request.json(await repository.copies.exportAll(now()), HttpStatus.Ok, {
        'content-disposition': `attachment; filename="budget-${today()}.json"`,
      }),
    )

    .post('/import', async (request) => {
      const file = parseExport(await uploadedExport(request));
      return request.json(await repository.copies.importAll(file), HttpStatus.Ok);
    });
}
