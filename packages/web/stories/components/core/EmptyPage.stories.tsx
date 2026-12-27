import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from 'antd';
import { EmptyPage } from '#src/components/core/EmptyPage.tsx';

const meta = {
  component: EmptyPage,
  args: { children: 'There are no rules yet.' },
} satisfies Meta<typeof EmptyPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const WithNextStep: Story = { args: { action: <Button>Add a rule</Button> } };
