import type { Meta, StoryObj } from '@storybook/react-vite';
import { ForecastReport } from '#src/components/features/forecast/ForecastReport/ForecastReport.tsx';

const meta = {
  component: ForecastReport,
  args: { scenario: null },
} satisfies Meta<typeof ForecastReport>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
