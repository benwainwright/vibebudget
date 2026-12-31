import '#stories/support/keep-apart-from-app.ts';
import '#stories/support/stay-in-storybook.ts';
import type { Preview } from '@storybook/react-vite';
import 'antd/dist/reset.css';
import { Providers } from '#src/app/Providers/Providers.tsx';
import { AtAddress } from '#stories/support/AtAddress.tsx';
import { chooseReplies } from '#stories/support/chosen-replies.ts';
import { buildAddressIn, readReplies } from '#stories/support/on-page.ts';
import '#src/styles/controls.css';
import '#src/styles/page.css';
import '#src/styles/tables.css';
import './preview.css';

const preview: Preview = {
  tags: ['autodocs'],
  parameters: {
    options: { storySort: { order: ['core', 'domain', 'features', '*', 'pages'] } },
    a11y: { options: { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } },
  },
  beforeEach: ({ parameters }) => {
    chooseReplies(readReplies(parameters));
  },
  decorators: [
    (Story, { parameters }) => (
      <Providers>
        <AtAddress {...buildAddressIn(parameters)}>
          <div className={parameters['layout'] === 'fullscreen' ? undefined : 'without-top-bar'}>
            <Story />
          </div>
        </AtAddress>
      </Providers>
    ),
  ],
};

export default preview;
