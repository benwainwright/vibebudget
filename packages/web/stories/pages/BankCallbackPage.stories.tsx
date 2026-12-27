import type { Meta, StoryObj } from '@storybook/react-vite';
import { BankCallbackPage } from '#src/pages/BankCallbackPage/BankCallbackPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN, Refusal } from '#stories/support/refusal.ts';

const LINKED = 'POST /api/bank/links/link/complete';

const meta = {
  component: BankCallbackPage,
  parameters: onPage({ at: '/bank/callback?state=link&code=code' }),
} satisfies Meta<typeof BankCallbackPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Linked: Story = {
  parameters: onPage({ replies: { [LINKED]: { accountIds: ['current', 'joint'] } } }),
};

export const ApproveInMonzo: Story = {
  parameters: onPage({
    replies: {
      [LINKED]: new Refusal({
        error: 'Open the Monzo app and allow access, then carry on here.',
        code: 'approval_pending',
      }),
    },
  }),
};

export const Refused: Story = {
  parameters: onPage({ at: '/bank/callback?state=link&error=access_denied' }),
};

export const Failed: Story = { parameters: onPage({ replies: { [LINKED]: DOWN } }) };
