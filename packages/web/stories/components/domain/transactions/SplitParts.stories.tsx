import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { partOf } from '#src/components/domain/transactions/SplitParts/parts.ts';
import { SplitParts } from '#src/components/domain/transactions/SplitParts/SplitParts.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';
import { SPLIT } from '#stories/support/sample-money.ts';

const meta = {
  component: SplitParts,
  args: {
    parts: SPLIT.splits.map((split) => partOf(split)),
    total: 6000,
    problems: [],
    fewest: 2,
    onChange: fn(),
  },
  render: ({ parts, onChange, ...rest }) => (
    <Remembered
      start={parts}
      onChange={(next) => {
        onChange([...next]);
      }}
    >
      {(kept, keep) => <SplitParts {...rest} parts={kept} onChange={keep} />}
    </Remembered>
  ),
} satisfies Meta<typeof SplitParts>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
