import type { Meta, StoryObj } from '@storybook/react-vite';
import { NoMatches } from '#src/components/core/NoMatches.tsx';

const meta = {
  component: NoMatches,
  args: { what: 'categories', search: 'holdiay' },
} satisfies Meta<typeof NoMatches>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
