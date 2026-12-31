import type { Meta, StoryObj } from '@storybook/react-vite';
import { ReviewPage } from '#src/pages/ReviewPage/ReviewPage.tsx';
import { onPage } from '#stories/support/on-page.ts';
import { DOWN } from '#stories/support/refusal.ts';
import { REVIEW } from '#stories/support/sample-review.ts';

const meta = { component: ReviewPage, parameters: onPage({ at: '/review' }) } satisfies Meta<typeof ReviewPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const NothingToChange: Story = { parameters: onPage({ replies: { 'GET /api/review': { ...REVIEW, suggestions: [] } } }) };

export const Reviewed: Story = { parameters: onPage({ replies: { 'GET /api/review': { ...REVIEW, isReviewed: true } } }) };

export const Failed: Story = { parameters: onPage({ replies: { 'GET /api/review': DOWN } }) };
