import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { Remembered } from '#stories/support/Remembered.tsx';
import { TagsField } from '#src/components/domain/transactions/TagsField/TagsField.tsx';

const meta = {
  component: TagsField,
  args: { value: ['holiday'], onChange: fn() },
  render: ({ value }) => <Remembered start={value}>{(tags, setTags) => <TagsField value={tags} onChange={setTags} />}</Remembered>,
} satisfies Meta<typeof TagsField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
