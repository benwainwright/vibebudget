import type { Meta, StoryObj } from '@storybook/react-vite';
import { SpokenHead } from '#src/components/core/SpokenHead/SpokenHead.tsx';

const meta = {
  component: SpokenHead,
  args: { columns: ['Date', 'Payee', 'Amount'] },
  render: (head) => (
    <table className="app-table" aria-label="Activity">
      <SpokenHead {...head} />
      <tbody>
        <tr>
          <td>12 Jan</td>
          <th scope="row">Corner Shop</th>
          <td className="num">-£12.50</td>
        </tr>
      </tbody>
    </table>
  ),
} satisfies Meta<typeof SpokenHead>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
