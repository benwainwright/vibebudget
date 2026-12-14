import { fileURLToPath } from 'node:url';

// `npm run dev` entry point: loads settings from the repository root's
// .env.local and .env files (.env.local wins, and real environment variables
// win over both), then starts the server.
for (const file of ['.env.local', '.env']) {
  const path = fileURLToPath(new URL(`../../../${file}`, import.meta.url));
  try {
    process.loadEnvFile(path);
  } catch {
    // The file is optional.
  }
}

await import('./server.ts');
