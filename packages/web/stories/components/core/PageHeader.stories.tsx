import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from 'antd';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';

const meta = {
  component: PageHeader,
  args: { title: 'Scheduled payments' },
} satisfies Meta<typeof PageHeader>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const WithActions: Story = { args: { extra: <Button type="primary">Add payment</Button> } };
