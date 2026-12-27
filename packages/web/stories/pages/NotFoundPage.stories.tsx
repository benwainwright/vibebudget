import type { Meta, StoryObj } from '@storybook/react-vite';
import { NotFoundPage } from '#src/pages/NotFoundPage.tsx';
import { onPage } from '#stories/support/on-page.ts';

const meta = {
  component: NotFoundPage,
  parameters: onPage({ at: '/no-such-page' }),
} satisfies Meta<typeof NotFoundPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
