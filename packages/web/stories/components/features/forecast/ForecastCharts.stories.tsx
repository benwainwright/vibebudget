import type { Meta, StoryObj } from '@storybook/react-vite';
import ForecastCharts from '#src/components/features/forecast/ForecastCharts/ForecastCharts.tsx';
import { FORECAST } from '#stories/support/sample-budget.ts';

const meta = {
  component: ForecastCharts,
  args: { forecast: FORECAST },
} satisfies Meta<typeof ForecastCharts>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
