import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { ActivityPanel } from '#src/components/features/reports/ActivityPanel/ActivityPanel.tsx';
import { Opened } from '#stories/support/Opened.tsx';
import { TODAY, LAST_WEEK } from '#stories/support/sample-money.ts';

const meta = {
  component: ActivityPanel,
  args: {
    of: {
      kind: 'spending',
      title: 'Food this month',
      categories: [{ id: 'food', name: 'Food' }],
      from: LAST_WEEK,
      to: TODAY,
    },
    onClose: fn(),
  },
  render: ({ of }) => (
    <Opened by="See what makes it up">
      {(isOpen, close) => <ActivityPanel of={isOpen ? of : null} onClose={close} />}
    </Opened>
  ),
} satisfies Meta<typeof ActivityPanel>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
