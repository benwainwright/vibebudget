import '#stories/support/keep-apart-from-app.ts';
import type { Preview } from '@storybook/react-vite';
import 'antd/dist/reset.css';
import { MemoryRouter } from 'react-router';
import { Providers } from '#src/app/Providers/Providers.tsx';
import '#src/styles/controls.css';
import '#src/styles/page.css';
import '#src/styles/tables.css';
import './preview.css';

const preview: Preview = {
  tags: ['autodocs'],
  parameters: {
    options: { storySort: { order: ['core', 'app'] } },
    a11y: { options: { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } },
  },
  decorators: [
    (Story, { parameters }) => (
      <Providers>
        <MemoryRouter>
          <div className={parameters['layout'] === 'fullscreen' ? undefined : 'without-top-bar'}>
            <Story />
          </div>
        </MemoryRouter>
      </Providers>
    ),
  ],
};

export default preview;
