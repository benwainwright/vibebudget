import type { Meta, StoryObj } from '@storybook/react-vite';
import { SavedNote } from '#src/components/core/SavedNote/SavedNote.tsx';

const meta = {
  component: SavedNote,
  args: { saving: { isSuccess: true, submittedAt: 1 } },
} satisfies Meta<typeof SavedNote>;

export default meta;

type Story = StoryObj<typeof meta>;

export const JustSaved: Story = {};
