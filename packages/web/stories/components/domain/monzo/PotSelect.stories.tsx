import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { PotSelect } from '#src/components/domain/monzo/PotSelect/PotSelect.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';
import { POT_STATUS } from '#stories/support/sample-replies.ts';

const meta = {
  component: PotSelect,
  args: {
    label: 'Pot for Rent',
    value: 'pot-bills',
    placeholder: 'No pot',
    pots: POT_STATUS.pots,
    onChange: fn(),
  },
  render: ({ value, onChange, ...rest }) => (
    <Remembered start={value} onChange={onChange}>
      {(chosen, choose) => <PotSelect {...rest} value={chosen} onChange={choose} />}
    </Remembered>
  ),
} satisfies Meta<typeof PotSelect>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Chosen: Story = {};

export const NothingChosen: Story = { args: { value: null } };

export const WithProblem: Story = { args: { value: null, problem: 'Couldn’t load pots' } };
