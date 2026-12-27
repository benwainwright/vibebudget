import type { Meta, StoryObj } from '@storybook/react-vite';
import { ActivityHead } from '#src/components/domain/transactions/ActivityHead.tsx';

const meta = {
  component: ActivityHead,

  render: () => (
    <table className="app-table" aria-label="Activity">
      <ActivityHead />
      <tbody>
        <tr>
          <td>12 Jan</td>
          <th scope="row">Corner Shop</th>
          <td className="num">-£12.50</td>
        </tr>
      </tbody>
    </table>
  ),
} satisfies Meta<typeof ActivityHead>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
