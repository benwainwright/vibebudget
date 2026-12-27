import type { StorybookConfig } from '@storybook/react-vite';
import { mergeConfig } from 'vite';

const config: StorybookConfig = {
  framework: {
    name: '@storybook/react-vite',
    options: { builder: { viteConfigPath: '.storybook/vite.config.ts' } },
  },
  stories: [
    { directory: '../stories/components', files: '**/*.stories.tsx' },
    { directory: '../stories/pages', files: '**/*.stories.tsx', titlePrefix: 'pages' },
  ],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
  core: { disableTelemetry: true, disableWhatsNewNotifications: true, disableProjectJson: true },
  viteFinal: (config) => mergeConfig(config, { build: { chunkSizeWarningLimit: 1000 } }),
};

export default config;
