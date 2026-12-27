import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { FindSchedules } from '#src/components/features/scheduled-payments/FindSchedules/FindSchedules.tsx';
import { Opened } from '#stories/support/Opened.tsx';

const meta = {
  component: FindSchedules,
  args: { onClosed: fn() },
  render: ({ onClosed }) => (
    <Opened by="Find schedules">
      {(isOpen, close) =>
        isOpen && (
          <FindSchedules
            onClosed={() => {
              onClosed();
              close();
            }}
          />
        )
      }
    </Opened>
  ),
} satisfies Meta<typeof FindSchedules>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
