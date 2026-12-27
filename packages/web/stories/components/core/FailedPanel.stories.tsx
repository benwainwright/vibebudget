import type { Meta, StoryObj } from '@storybook/react-vite';
import { FailedPanel } from '#src/components/core/FailedPanel.tsx';
import { Opened } from '#stories/support/Opened.tsx';

const meta = {
  component: FailedPanel,
  render: () => (
    <Opened by="Open a panel that fails">{(isOpen) => isOpen && <FailedPanel />}</Opened>
  ),
} satisfies Meta<typeof FailedPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
