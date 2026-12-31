import type { Context } from 'hono';
import { gunzipSync } from 'node:zlib';

export async function readUploadedText(context: Context): Promise<string> {
  const raw = Buffer.from(await context.req.arrayBuffer());
  const file = context.req.header('content-type') === 'application/gzip' ? gunzipSync(raw) : raw;
  return file.toString('utf8');
}
