import type { Meta, StoryObj } from '@storybook/react-vite';
import { Input } from 'antd';
import { Field } from '#src/components/core/Field.tsx';

const meta = {
  component: Field,
  args: { label: 'Name', children: (control) => <Input {...control} /> },
} satisfies Meta<typeof Field>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Explained: Story = {
  args: { description: 'Shown on the Budget page', optional: true },
};

export const WithProblem: Story = { args: { error: 'Enter a name' } };

export const JustSaved: Story = { args: { saving: { isSuccess: true, submittedAt: 1 } } };
