import type { Meta, StoryObj } from '@storybook/react-vite';
import { PayeeReport } from '#src/components/features/reports/PayeeReport/PayeeReport.tsx';

const meta = {
  component: PayeeReport,
} satisfies Meta<typeof PayeeReport>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
