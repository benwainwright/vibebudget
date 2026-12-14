// Vercel Function serving /api/* (see vercel.json). `npm run build` bundles the
// Hono app from packages/api into _lib/server.mjs (folders starting with an
// underscore aren't functions themselves).
export { default } from './_lib/server.mjs';
