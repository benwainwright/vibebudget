import babel from '@rolldown/plugin-babel';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const toApi = {
  target: `http://localhost:${process.env['API_PORT'] ?? '3001'}`,
  changeOrigin: false,
};
const buildId = process.env['VERCEL_GIT_COMMIT_SHA'] ?? String(Date.now());
const isMeasuringCoverage =
  process.argv.includes('--coverage') || process.env['E2E_COVERAGE'] === '1';
const reactCompiler = isMeasuringCoverage ? [] : [babel({ presets: [reactCompilerPreset()] })];

export default defineConfig({
  plugins: [react(), ...reactCompiler],
  define: { __BUILD_ID__: JSON.stringify(buildId) },
  build: {
    sourcemap: true,
    chunkSizeWarningLimit: 1000,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/,
            },
            {
              name: 'antd-base',
              test: /node_modules[\\/](@ant-design|@rc-component|rc-[a-z-]+)[\\/]/,
            },
            { name: 'antd', test: /node_modules[\\/]antd[\\/]/ },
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
    port: Number(process.env['WEB_PORT'] ?? '5173'),
    proxy: { '/api': toApi, '/.well-known/oauth-': toApi },
  },
  test: {
    name: 'web',
    environment: 'jsdom',
    include: ['test/**/*.test.{ts,tsx}'],
    setupFiles: ['test/support/setup.ts'],
    css: { include: /\.module\.css$/, modules: { classNameStrategy: 'non-scoped' } },
    testTimeout: 15_000,
  },
});
