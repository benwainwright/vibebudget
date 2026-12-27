import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from 'antd';
import { fn } from 'storybook/test';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

const meta = {
  component: SlideIn,
  args: {
    open: false,
    title: 'Edit category',
    onClose: fn(),
    children: 'It comes in from the side on a computer, and up from the bottom on a phone.',
  },
  render: ({ open, onClose, ...rest }) => (
    <Remembered start={open}>
      {(isOpen, setIsOpen) => (
        <>
          <Button
            onClick={() => {
              setIsOpen(true);
            }}
          >
            Open the panel
          </Button>
          <SlideIn
            {...rest}
            open={isOpen}
            onClose={() => {
              onClose();
              setIsOpen(false);
            }}
          />
        </>
      )}
    </Remembered>
  ),
} satisfies Meta<typeof SlideIn>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Wide: Story = { args: { isWide: true } };

export const Short: Story = { args: { short: true } };
