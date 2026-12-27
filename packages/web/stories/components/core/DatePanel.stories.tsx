import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { DatePanel } from '#src/components/core/DatePanel/DatePanel.tsx';

import { YESTERDAY } from '#stories/support/sample-money.ts';

const meta = {
  component: DatePanel,
  args: { typed: YESTERDAY, onPick: fn() },
} satisfies Meta<typeof DatePanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
