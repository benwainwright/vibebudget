import type { Meta, StoryObj } from '@storybook/react-vite';
import { FormPage } from '#src/components/core/FormPage.tsx';

const meta = {
  component: FormPage,
  args: {
    children:
      'A page made of a form is never wider than this, so its lines stay easy to read however wide the window is. Its parts sit under each other with the same gap between them.',
  },
} satisfies Meta<typeof FormPage>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
