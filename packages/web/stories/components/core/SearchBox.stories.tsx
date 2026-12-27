import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { SearchBox } from '#src/components/core/SearchBox.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

const meta = {
  component: SearchBox,
  args: { what: 'categories', found: 3, value: '', onChange: fn() },
  render: ({ value, onChange, ...rest }) => (
    <Remembered start={value} onChange={onChange}>
      {(chosen, choose) => <SearchBox {...rest} value={chosen} onChange={choose} />}
    </Remembered>
  ),
} satisfies Meta<typeof SearchBox>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const Searching: Story = { args: { value: 'rent' } };
