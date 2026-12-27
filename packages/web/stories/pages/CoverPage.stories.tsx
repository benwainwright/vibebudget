import type { Meta, StoryObj } from '@storybook/react-vite';
import { CoverPage } from '#src/pages/CoverPage/CoverPage.tsx';
import { BUDGET_DOWN, OVERSPENT } from '#stories/support/budget-replies.ts';
import { onPage } from '#stories/support/on-page.ts';

const meta = {
  component: CoverPage,
  parameters: onPage({ at: '/cover/fun', path: '/cover/:categoryId' }),
} satisfies Meta<typeof CoverPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = { parameters: onPage({ replies: OVERSPENT }) };

export const NothingToCover: Story = {};

export const NoSuchCategory: Story = { parameters: onPage({ at: '/cover/gone' }) };

export const Failed: Story = { parameters: onPage({ replies: BUDGET_DOWN }) };
