import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { RuleForm } from '#src/components/domain/rules/RuleForm/RuleForm.tsx';
import { RULE } from '#stories/support/sample-replies.ts';

const meta = {
  component: RuleForm,
  args: { rule: null, onDone: fn() },
} satisfies Meta<typeof RuleForm>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Add: Story = {};

export const Edit: Story = { args: { rule: RULE, onDelete: fn() } };
