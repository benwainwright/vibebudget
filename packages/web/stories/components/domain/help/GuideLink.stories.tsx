import type { Meta, StoryObj } from '@storybook/react-vite';
import { GuideLink } from '#src/components/domain/help/GuideLink.tsx';

const meta = {
  component: GuideLink,
} satisfies Meta<typeof GuideLink>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
