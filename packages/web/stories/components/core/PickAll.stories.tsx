import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { PickAll } from '#src/components/core/PickAll.tsx';

const meta = {
  component: PickAll,
  args: { shown: ['rent', 'food'], picked: [], pick: fn() },
} satisfies Meta<typeof PickAll>;

export default meta;

type Story = StoryObj<typeof meta>;

export const NonePicked: Story = {};

export const SomePicked: Story = { args: { picked: ['rent'] } };

export const AllPicked: Story = { args: { picked: ['rent', 'food'] } };

export const NothingToPick: Story = { args: { shown: [] } };
