import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { buildRuleOf } from '@budget/core';
import { TargetEditor } from '#src/components/domain/targets/TargetEditor/TargetEditor.tsx';
import { THIS_MONTH } from '#stories/support/sample-money.ts';

const meta = {
  component: TargetEditor,
  args: {
    name: 'Food',
    month: THIS_MONTH,
    rule: buildRuleOf({ amount: 35_000 }),
    need: 5000,
    funded: 30_000,
    setHere: false,
    before: null,
    snoozed: false,
    givenUp: 0,
    onSave: fn(),
    onReset: fn(),
    onDelete: fn(),
    onSnooze: fn(),
    onAskAgain: fn(),
  },
} satisfies Meta<typeof TargetEditor>;

export default meta;

type Story = StoryObj<typeof meta>;

export const PartFunded: Story = {};

export const Funded: Story = { args: { need: 0, funded: 35_000 } };

export const Snoozed: Story = { args: { snoozed: true } };

export const NoTarget: Story = { args: { rule: null, need: null, funded: 0 } };
