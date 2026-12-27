import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { FileField } from '#src/components/core/FileField/FileField.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

const meta = {
  component: FileField,
  args: {
    label: 'Statement',
    description: 'A CSV file',
    accept: '.csv',
    file: null,
    onChoose: fn(),
  },
  render: ({ file, onChoose, ...rest }) => (
    <Remembered start={file} onChange={onChoose}>
      {(chosen, choose) => <FileField {...rest} file={chosen} onChoose={choose} />}
    </Remembered>
  ),
} satisfies Meta<typeof FileField>;

export default meta;

type Story = StoryObj<typeof meta>;

export const NothingChosen: Story = {};

export const Chosen: Story = { args: { file: new File([''], 'statement.csv') } };

export const WithProblem: Story = { args: { error: 'Choose a file' } };
