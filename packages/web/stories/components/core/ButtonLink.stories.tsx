import type { Meta, StoryObj } from '@storybook/react-vite';
import { ButtonLink } from '#src/components/core/ButtonLink/ButtonLink.tsx';

const meta = {
  component: ButtonLink,
  args: { to: '/settings/accounts/link', children: 'Link Monzo' },
} satisfies Meta<typeof ButtonLink>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const NotYet: Story = { args: { disabled: true } };
