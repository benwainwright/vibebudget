import type { Meta, StoryObj } from '@storybook/react-vite';
import { MonzoClientForm } from '#src/components/domain/monzo/MonzoClientForm/MonzoClientForm.tsx';

const meta = {
  component: MonzoClientForm,
} satisfies Meta<typeof MonzoClientForm>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
