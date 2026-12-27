import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { DeleteButton } from '#src/components/core/DeleteButton/DeleteButton.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';

const meta = {
  component: FormButtons,
  args: { save: 'Save', onCancel: fn(), onSave: fn(), entered: [] },
} satisfies Meta<typeof FormButtons>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};

export const Saving: Story = { args: { isSaving: true } };

export const Disabled: Story = { args: { isDisabled: true } };

export const Dangerous: Story = { args: { save: 'Delete', isDanger: true } };

export const WithExtra: Story = {
  args: { extra: <DeleteButton label="Delete Rent" hasLabel warning="Delete Rent?" onConfirm={fn()} /> },
};
