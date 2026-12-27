import type { Meta, StoryObj } from '@storybook/react-vite';
import { AccessTokens } from '#src/components/features/settings/AccessTokens/AccessTokens.tsx';

const meta = {
  component: AccessTokens,
} satisfies Meta<typeof AccessTokens>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
