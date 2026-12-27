import type { Meta, StoryObj } from '@storybook/react-vite';
import { MovePage } from '#src/pages/MovePage/MovePage.tsx';
import { BUDGET_DOWN } from '#stories/support/budget-replies.ts';
import { onPage } from '#stories/support/on-page.ts';

const meta = {
  component: MovePage,
  parameters: onPage({ at: '/move/food', path: '/move/:categoryId' }),
} satisfies Meta<typeof MovePage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const NoSuchCategory: Story = { parameters: onPage({ at: '/move/gone' }) };

export const Failed: Story = { parameters: onPage({ replies: BUDGET_DOWN }) };
