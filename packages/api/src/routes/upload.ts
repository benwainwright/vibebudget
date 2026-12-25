import type { Context } from 'hono';
import { gunzipSync } from 'node:zlib';

/** The text of an uploaded file. Big ones come gzipped. */
export async function uploadedText(c: Context): Promise<string> {
  const raw = Buffer.from(await c.req.arrayBuffer());
  const file = c.req.header('content-type') === 'application/gzip' ? gunzipSync(raw) : raw;
  return file.toString('utf8');
}
