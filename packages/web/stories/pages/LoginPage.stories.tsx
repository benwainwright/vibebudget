import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { LoginPage } from '#src/pages/LoginPage/LoginPage.tsx';
import { onPage } from '#stories/support/on-page.ts';

const meta = {
  component: LoginPage,
  args: { onSignedIn: fn() },
  parameters: onPage({ at: '/' }),
} satisfies Meta<typeof LoginPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
