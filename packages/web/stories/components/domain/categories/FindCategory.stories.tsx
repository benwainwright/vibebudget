import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { FindCategory } from '#src/components/domain/categories/FindCategory.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

const meta = {
  component: FindCategory,
  args: { found: 5, value: '', onChange: fn(), children: 'Showing 5 of 5 categories' },
  render: ({ found, value, onChange, children }) => (
    <Remembered start={value} onChange={onChange}>
      {(text, setText) => (
        <FindCategory found={found} value={text} onChange={setText}>
          {children}
        </FindCategory>
      )}
    </Remembered>
  ),
} satisfies Meta<typeof FindCategory>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
