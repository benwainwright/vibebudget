import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { QueryInput } from '#src/components/domain/rules/QueryInput/QueryInput.tsx';

const meta = {
  component: QueryInput,
  args: { value: '', onSearch: fn(), listValues: (field) => (field === 'category' ? ['Food', 'Going out'] : []) },
} satisfies Meta<typeof QueryInput>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const Filled: Story = { args: { value: 'category = Food and amount > 20' } };

export const ChangingWhatMatches: Story = { args: { value: 'set category = Food where payee ~~ tesco', onSet: fn() } };

export const WithProblem: Story = { args: { value: 'categry = Food' } };
