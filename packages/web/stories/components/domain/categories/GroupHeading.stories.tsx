import type { Meta, StoryObj } from '@storybook/react-vite';
import { GroupHeading } from '#src/components/domain/categories/GroupHeading.tsx';

const meta = {
  component: GroupHeading,
  args: { before: undefined, group: 'Everyday' },
} satisfies Meta<typeof GroupHeading>;

export default meta;

type Story = StoryObj<typeof meta>;

export const NewGroup: Story = {};

export const AfterAnotherGroup: Story = { args: { before: 'Bills' } };

export const EndOfGroups: Story = { args: { before: 'Bills', group: '' } };
