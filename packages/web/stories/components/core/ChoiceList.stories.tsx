import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { ChoiceList } from '#src/components/core/ChoiceList/ChoiceList.tsx';

const meta = {
  component: ChoiceList,
  args: {
    'aria-label': 'How often',
    style: { width: 240 },
    options: [
      { value: 'weekly', label: 'Every week' },
      { value: 'monthly', label: 'Every month' },
    ],
    onChange: fn(),
  },
} satisfies Meta<typeof ChoiceList>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Chosen: Story = { args: { defaultValue: 'monthly' } };

export const NothingChosen: Story = { args: { placeholder: 'Choose how often' } };

export const Disabled: Story = { args: { defaultValue: 'weekly', disabled: true } };
