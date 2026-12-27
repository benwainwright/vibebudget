import type { Meta, StoryObj } from '@storybook/react-vite';
import { HowThisWorks } from '#src/components/core/HowThisWorks/HowThisWorks.tsx';

const meta = {
  component: HowThisWorks,
  args: { children: 'Each month starts with what was left over from the last.' },
} satisfies Meta<typeof HowThisWorks>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
