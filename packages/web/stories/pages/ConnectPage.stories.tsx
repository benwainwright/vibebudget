import type { Meta, StoryObj } from '@storybook/react-vite';
import { ConnectPage } from '#src/pages/ConnectPage/ConnectPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { Refusal } from '#stories/support/refusal.ts';

const CHALLENGE_LENGTH = 43;

const ASKED = new URLSearchParams({
  response_type: 'code',
  client_id: 'sample',
  redirect_uri: 'https://claude.ai/api/callback',
  code_challenge: 'x'.repeat(CHALLENGE_LENGTH),
  code_challenge_method: 'S256',
}).toString();

const meta = {
  component: ConnectPage,
  parameters: onPage({ at: `/connect?${ASKED}` }),
} satisfies Meta<typeof ConnectPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {
  parameters: onPage({
    replies: { 'GET /api/oauth/request': { name: 'Claude', host: 'claude.ai' } },
  }),
};

export const NotTrusted: Story = {
  parameters: onPage({
    replies: {
      'GET /api/oauth/request': new Refusal({
        error:
          'This app didn’t ask to connect in a way that can be trusted. Try again from the app.',
      }),
    },
  }),
};

export const LinkIsIncomplete: Story = { parameters: onPage({ at: '/connect' }) };
