import type { Meta, StoryObj } from '@storybook/react-vite';
import { RiskNote } from '#src/components/domain/payments/RiskNote.tsx';

const meta = {
  component: RiskNote,
  args: { risk: { needed: 30_000, spare: 4500, short: 0, atRisk: undefined } },
} satisfies Meta<typeof RiskNote>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Covered: Story = {};

export const AtRisk: Story = {
  args: {
    risk: {
      needed: 95_000,
      spare: 0,
      short: 2000,
      atRisk: {
        recurringId: 'rent',
        status: 'due',
        name: 'Rent',
        date: '2027-01-01',
        amount: -95_000,
      },
    },
  },
};
