// Vercel Function serving /api/* (see vercel.json). `npm run build` bundles the
// Hono app from packages/api into _lib/server.mjs (folders starting with an
// underscore aren't functions themselves).
// Sourcemaps must be on before the bundle loads, so it is imported dynamically.
process.setSourceMapsEnabled(true);
const { default: app } = await import('./_lib/server.mjs');
export default app;
