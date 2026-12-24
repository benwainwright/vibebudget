import basicSsl from '@vitejs/plugin-basic-ssl';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // `npm run dev:https` serves https://localhost:5173 with a self-signed
  // certificate, for bank providers that only redirect back to https URLs.
  plugins: [react(), ...(process.env.DEV_HTTPS ? [basicSsl()] : [])],
  // Each build gets its own id, so data cached by an older build is thrown away.
  define: { __BUILD_ID__: JSON.stringify(process.env.VERCEL_GIT_COMMIT_SHA ?? String(Date.now())) },
  build: {
    // Ship sourcemaps so errors in production show the original file and line,
    // both in the browser's dev tools and in the stack traces the app reports.
    sourcemap: true,
    // Ant Design arrives as one chunk of about 270 kB gzipped, cached across deploys.
    chunkSizeWarningLimit: 1000,
    rolldownOptions: {
      output: {
        // Libraries change far less often than the app, so they go in their own
        // files and stay in the browser's cache across deploys.
        advancedChunks: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
            { name: 'antd', test: /node_modules[\\/](antd|@ant-design|@rc-component|rc-[a-z-]+)[\\/]/ },
            // Only the forecast has charts, so this is loaded with them.
            {
              name: 'charts',
              test: /node_modules[\\/](recharts|victory-vendor|d3-[a-z-]+|internmap|@reduxjs|react-redux|redux|redux-thunk|immer|reselect|es-toolkit|decimal\.js-light|eventemitter3)[\\/]/,
            },
            { name: 'vendor', test: /node_modules/ },
          ],
        },
      },
    },
  },
  server: {
    port: Number(process.env.WEB_PORT ?? 5173),
    proxy: { '/api': `http://localhost:${process.env.API_PORT ?? 3001}` },
  },
  test: {
    name: 'web',
    environment: 'jsdom',
    include: ['test/**/*.test.{ts,tsx}'],
    setupFiles: ['test/setup.ts'],
    css: false,
    // A file's first test also loads Ant Design, which can pass 5s on a busy machine.
    testTimeout: 15_000,
  },
});
