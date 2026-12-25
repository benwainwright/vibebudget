import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

for (const file of ['.env.local', '.env']) {
  const path = fileURLToPath(new URL(`../../../${file}`, import.meta.url));
  if (existsSync(path)) process.loadEnvFile(path);
}

await import('./server.ts');
