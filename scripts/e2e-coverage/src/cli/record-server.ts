import { randomUUID } from 'node:crypto';
import { subscribe } from 'node:diagnostics_channel';
import { appendFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { describeRequest } from '#scripts/e2e-coverage/src/api-request.ts';
import { REQUESTS_FOLDER } from '#scripts/e2e-coverage/src/recordings.ts';

const file = path.join(REQUESTS_FOLDER, `${randomUUID()}.jsonl`);
mkdirSync(REQUESTS_FOLDER, { recursive: true });

subscribe('http.server.request.start', (message) => {
  const request = describeRequest(message);
  if (request) {
    appendFileSync(file, `${JSON.stringify(request)}\n`);
  }
});

process.on('SIGTERM', () => {
  process.exit();
});
