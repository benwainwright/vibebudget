import type { Meta, StoryObj } from '@storybook/react-vite';
import { Amount } from '#src/components/Amount.tsx';
import { SlimList } from '#src/components/SlimRow/SlimList.tsx';
import { SlimPill } from '#src/components/SlimRow/SlimPill.tsx';
import { SlimRow } from '#src/components/SlimRow/SlimRow.tsx';

const meta = {
  component: SlimRow,
  args: {
    testId: 'row',
    date: '2027-01-12',
    name: 'Corner Shop',
    to: '/transactions',
    category: <SlimPill color="blue">Food</SlimPill>,
    edit: null,
    amount: <Amount value={-1250} />,
  },
  render: (row) => (
    <SlimList testId="rows">
      <SlimRow {...row} />
    </SlimList>
  ),
} satisfies Meta<typeof SlimRow>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const LongName: Story = { args: { name: 'The Very Long Named Corner Shop and Post Office of Little Snoring' } };

export const Late: Story = { args: { category: <SlimPill color="red">Overdue</SlimPill> } };
