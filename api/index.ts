// Vercel Function serving /api/* (see vercel.json). The Hono app lives in
// packages/api; this file only tells Vercel where it is.
export { default } from '../packages/api/src/vercel.ts';
