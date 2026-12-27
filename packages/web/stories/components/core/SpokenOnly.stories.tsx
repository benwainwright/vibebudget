import type { Meta, StoryObj } from '@storybook/react-vite';
import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';

const meta = {
  component: SpokenOnly,
  args: { children: 'Only screen readers read this' },
  render: ({ children }) => (
    <>
      The words after this can’t be seen, but a screen reader reads them.{' '}
      <SpokenOnly>{children}</SpokenOnly>
    </>
  ),
} satisfies Meta<typeof SpokenOnly>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
