import { fileURLToPath } from 'node:url';
import { writeVercelOutput } from '../vercel-output.ts';

// `npm run build:vercel`: writes .vercel/output at the repository root.
const root = fileURLToPath(new URL('../../../..', import.meta.url));
const output = await writeVercelOutput({ root, region: process.env.VERCEL_FUNCTION_REGION });
console.log(`Vercel build output written to ${output}`);
