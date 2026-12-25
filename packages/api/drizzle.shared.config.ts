import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/shared-schema.ts',
  out: './drizzle/shared',
});
