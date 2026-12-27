import type { Meta, StoryObj } from '@storybook/react-vite';
import { Notice } from '#src/components/core/Notice.tsx';

const meta = {
  component: Notice,
  args: { type: 'info', showIcon: true, title: 'Syncing with Monzo is off.' },
} satisfies Meta<typeof Notice>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const News: Story = {
  args: { type: 'success', kind: 'news', title: 'No duplicates found.' },
};

export const Warning: Story = { args: { type: 'warning', title: 'Access to Monzo has lapsed' } };

export const Problem: Story = {
  args: { type: 'error', title: 'Linking failed', description: 'Monzo didn’t answer.' },
};
