import type { Meta, StoryObj } from '@storybook/react-vite';
import { Input } from 'antd';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { FocusOnceOpen } from '#src/components/core/FocusOnceOpen/FocusOnceOpen.tsx';
import { Opened } from '#stories/support/Opened.tsx';

const meta = {
  component: FocusOnceOpen,
  args: { children: <Input aria-label="Name" /> },
  render: ({ children }) => (
    <Opened by="Open the panel">
      {(isOpen, close) => (
        <SlideIn open={isOpen} title="The field is ready to type in" onClose={close}>
          <FocusOnceOpen>{children}</FocusOnceOpen>
        </SlideIn>
      )}
    </Opened>
  ),
} satisfies Meta<typeof FocusOnceOpen>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
