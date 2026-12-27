import type { Meta, StoryObj } from '@storybook/react-vite';
import { AppBadge } from '#src/components/features/frame/AppBadge/AppBadge.tsx';

const meta = {
  component: AppBadge,
  render: () => (
    <>
      <AppBadge />
      This shows nothing on the page. In the app, it keeps the number on the app’s icon up to date.
    </>
  ),
} satisfies Meta<typeof AppBadge>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
