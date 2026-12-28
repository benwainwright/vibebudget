import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from 'antd';
import { fn } from 'storybook/test';
import { ConfirmPanel } from '#src/components/core/ConfirmPanel/ConfirmPanel.tsx';
import { SwitchField } from '#src/components/core/SwitchField.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

const meta = {
  component: ConfirmPanel,
  args: {
    open: false,
    title: 'Delete 4 transactions?',
    confirmText: 'Delete',
    danger: true,
    onConfirm: fn(),
    onClose: fn(),
    children: 'This can’t be undone.',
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
            Ask first
          </Button>
          <ConfirmPanel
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
} satisfies Meta<typeof ConfirmPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Dangerous: Story = {};

export const Usual: Story = {
  args: { title: 'Move these payments?', confirmText: 'Move', danger: false, children: 'You can move them back afterwards.' },
};

export const WithAChoice: Story = {
  args: {
    title: 'Change 4 transactions?',
    confirmText: 'Change',
    danger: false,
    also: <SwitchField label="Do the same for future ones" checked={false} onChange={fn()} />,
  },
};
