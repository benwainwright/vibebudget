import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { DASHBOARD_SECTIONS } from '@budget/core';
import { DashboardCustomiser } from '#src/components/features/home/DashboardCustomiser/DashboardCustomiser.tsx';
import { Opened } from '#stories/support/Opened.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

const meta = {
  component: DashboardCustomiser,
  args: {
    open: false,
    layout: { order: [...DASHBOARD_SECTIONS], hidden: [], categories: ['food'] },
    saving: { isSuccess: false, submittedAt: 0 },
    onChange: fn(),
    onClose: fn(),
  },
  render: ({ layout, onChange, ...rest }) => (
    <Remembered start={layout} onChange={onChange}>
      {(kept, keep) => (
        <Opened by="Customise">
          {(isOpen, close) => (
            <DashboardCustomiser
              {...rest}
              layout={kept}
              onChange={keep}
              open={isOpen}
              onClose={close}
            />
          )}
        </Opened>
      )}
    </Remembered>
  ),
} satisfies Meta<typeof DashboardCustomiser>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
