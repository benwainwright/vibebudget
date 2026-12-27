import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { TagPayee } from '#src/components/features/transactions/TagPayee/TagPayee.tsx';
import { Opened } from '#stories/support/Opened.tsx';

const meta = {
  component: TagPayee,
  args: { name: 'Corner Shop', onClose: fn() },
  render: ({ name }) => <Opened by="Open it">{(isOpen, close) => <TagPayee name={isOpen ? name : null} onClose={close} />}</Opened>,
} satisfies Meta<typeof TagPayee>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
