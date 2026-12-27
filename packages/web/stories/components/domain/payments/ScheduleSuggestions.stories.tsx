import type { Meta, StoryObj } from '@storybook/react-vite';
import { ScheduleSuggestions } from '#src/components/domain/payments/ScheduleSuggestions/ScheduleSuggestions.tsx';
import { SUGGESTIONS } from '#stories/support/sample-replies.ts';

const meta = {
  component: ScheduleSuggestions,
  args: { suggestions: SUGGESTIONS },
} satisfies Meta<typeof ScheduleSuggestions>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
