import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { RiskNote } from '#src/components/domain/payments/RiskNote.tsx';
import {
  CategoryChoices,
  type CategoryChoice,
} from '#src/components/domain/categories/CategoryChoices.tsx';

const LATE_RENT = {
  recurringId: 'rent',
  name: 'Rent',
  date: '2027-01-01',
  amount: -95_000,
  status: 'due' as const,
};

const meta = {
  component: CategoryChoices<CategoryChoice>,
  args: {
    label: 'Cover from',
    choices: [
      { id: 'food', name: 'Food', group: 'Everyday', available: 12_000 },
      { id: 'fun', name: 'Going out', group: 'Everyday', available: 3000, needs: 5000 },
      {
        id: 'rent',
        name: 'Rent',
        group: 'Bills',
        available: 95_000,
        warn: true,
        note: <RiskNote risk={{ needed: 95_000, spare: 0, short: 2000, atRisk: LATE_RENT }} />,
      },
    ],
    onChoose: fn(),
  },
} satisfies Meta<typeof CategoryChoices<CategoryChoice>>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Disabled: Story = { args: { disabled: true } };
