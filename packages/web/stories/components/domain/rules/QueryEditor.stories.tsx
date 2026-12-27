import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { QueryEditor } from '#src/components/domain/rules/QueryEditor/QueryEditor.tsx';
import { Remembered } from '#stories/support/Remembered.tsx';

const RULE_TEXT = 'set category = Food where payee ~~ "corner shop"';

const meta = {
  component: QueryEditor,
  args: { value: 'payee ~~ "corner shop"', onChange: fn() },
  render: ({ value, onChange, ...rest }) => (
    <Remembered start={value} onChange={onChange}>
      {(query, setQuery) => <QueryEditor {...rest} value={query} onChange={setQuery} />}
    </Remembered>
  ),
} satisfies Meta<typeof QueryEditor>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Search: Story = {};

export const Rule: Story = { args: { value: RULE_TEXT, rule: true } };

export const WithProblem: Story = { args: { value: '', error: 'Enter what to match' } };
