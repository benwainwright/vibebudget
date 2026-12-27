import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { DeleteButton } from '#src/components/core/DeleteButton/DeleteButton.tsx';

const meta = {
  component: DeleteButton,
  args: { label: 'Delete Rent', warning: 'Delete Rent?', onConfirm: fn() },
} satisfies Meta<typeof DeleteButton>;

export default meta;

type Story = StoryObj<typeof meta>;

export const IconAlone: Story = {};

export const WithWord: Story = { args: { hasLabel: true } };

export const Revoking: Story = {
  args: { label: 'Revoke Laptop', verb: 'Revoke', hasLabel: true, warning: 'Revoke this token?' },
};

export const Disabled: Story = { args: { disabled: true } };
