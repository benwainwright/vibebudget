import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryText } from '#src/components/domain/rules/QueryText/QueryText.tsx';

const meta = {
  component: QueryText,
  args: { query: 'payee contains "Corner Shop" and amount < -10 order by date desc' },
} satisfies Meta<typeof QueryText>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Search: Story = {};

export const Rule: Story = {
  args: { query: 'when payee contains "Corner Shop" then category = "Food"', rule: true },
};
