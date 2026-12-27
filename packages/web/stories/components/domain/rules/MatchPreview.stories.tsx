import type { Meta, StoryObj } from '@storybook/react-vite';
import { MatchPreview } from '#src/components/domain/rules/MatchPreview/MatchPreview.tsx';

const meta = {
  component: MatchPreview,
  args: { query: 'payee ~~ "corner shop"' },
} satisfies Meta<typeof MatchPreview>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
