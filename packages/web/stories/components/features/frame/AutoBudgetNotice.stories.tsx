import type { Meta, StoryObj } from '@storybook/react-vite';
import { AutoBudgetNotice } from '#src/components/features/frame/AutoBudgetNotice/AutoBudgetNotice.tsx';

const meta = {
  component: AutoBudgetNotice,
} satisfies Meta<typeof AutoBudgetNotice>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
