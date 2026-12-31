import type { Meta, StoryObj } from '@storybook/react-vite';
import { Bar, BarChart, Tooltip, XAxis, YAxis } from 'recharts';
import { Chart } from '#src/components/domain/charts/Chart/Chart.tsx';
import { MARGIN, ON_HAND, X_AXIS, Y_AXIS } from '#src/components/domain/charts/Chart/chart-style.ts';
import { Details } from '#src/components/domain/charts/Chart/Details.tsx';
import { Key } from '#src/components/domain/charts/Chart/Key.tsx';
import { createPointing } from '#src/components/domain/charts/Chart/pointing.tsx';

const VISITS = [
  { month: 'Oct', visits: 4 },
  { month: 'Nov', visits: 7 },
  { month: 'Dec', visits: 5 },
];

const meta = {
  component: Chart,
  args: {
    title: 'Visits to the shop',
    note: 'Each month',
    legend: <Key colour={ON_HAND}>Visits</Key>,
    children: (
      <BarChart data={VISITS} margin={MARGIN}>
        <XAxis dataKey="month" {...X_AXIS} />
        <YAxis {...Y_AXIS} />
        <Tooltip
          content={createPointing(VISITS, ({ month, visits }) => (
            <Details title={month} rows={[{ name: 'Visits', colour: ON_HAND, value: String(visits) }]} />
          ))}
        />
        <Bar dataKey="visits" fill={ON_HAND} isAnimationActive={false} />
      </BarChart>
    ),
  },
} satisfies Meta<typeof Chart>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
