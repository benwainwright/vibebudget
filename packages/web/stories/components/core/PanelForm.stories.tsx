import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { PanelForm } from '#src/components/core/PanelForm/PanelForm.tsx';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { TextField } from '#src/components/core/TextField.tsx';

const LABELS = ['Name', 'Street', 'Town', 'County', 'Postcode', 'Country', 'Phone', 'Email', 'Website', 'Notes'];

const listFieldsFor = (labels: readonly string[]) =>
  labels.map((label) => <TextField key={label} label={label} value="" onChange={fn()} />);

const meta = {
  component: PanelForm,
  args: {
    'aria-label': 'Address',
    buttons: <FormButtons save="Save" entered={[]} onCancel={fn()} onSave={fn()} />,
    children: listFieldsFor(LABELS),
  },
  render: (form) => (
    <SlideIn open title="Edit address" onClose={fn()}>
      <PanelForm {...form} />
    </SlideIn>
  ),
} satisfies Meta<typeof PanelForm>;

export default meta;

type Story = StoryObj<typeof meta>;

export const LongerThanThePanel: Story = {};

export const Short: Story = { args: { children: listFieldsFor(LABELS.slice(0, 2)) } };

export const WithAnIntroduction: Story = { args: { intro: <p>Where letters go.</p> } };
