process.setSourceMapsEnabled(true);
const { default: app } = await import('./_lib/server.mjs');
export default app;
