import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { CategoryPicker } from '#src/components/domain/categories/CategoryPicker/CategoryPicker.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

const meta = {
  component: CategoryPicker,
  args: { label: 'Category', value: 'food', onChange: fn() },
  render: ({ value, onChange, ...rest }) => (
    <Remembered start={value} onChange={onChange}>
      {(chosen, choose) => <CategoryPicker {...rest} value={chosen} onChange={choose} />}
    </Remembered>
  ),
} satisfies Meta<typeof CategoryPicker>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Chosen: Story = {};

export const NothingChosen: Story = { args: { value: null, optional: true } };

export const WithProblem: Story = { args: { value: null, error: 'Choose a category' } };
