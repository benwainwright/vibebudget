import { defineConfig } from 'drizzle-kit';

/** Migrations for what isn't part of anyone's budget. The build copies them along with the budget's, inside whose folder they are. */
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/shared-schema.ts',
  out: './drizzle/shared',
});
