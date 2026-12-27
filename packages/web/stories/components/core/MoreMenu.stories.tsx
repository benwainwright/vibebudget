import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { deleteItem, editItem } from '#src/components/core/MoreMenu/usual-items.tsx';
import { MoreMenu } from '#src/components/core/MoreMenu/MoreMenu.tsx';

const meta = {
  component: MoreMenu,
  args: { name: 'Rent', items: [editItem(fn()), deleteItem('Delete Rent?', fn())] },
} satisfies Meta<typeof MoreMenu>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Disabled: Story = { args: { disabled: true } };
