import type { Meta, StoryObj } from '@storybook/react-vite';
import { PageTable } from '#src/components/core/PageTable/PageTable.tsx';

const meta = {
  component: PageTable,
  args: {
    label: 'Budget table',
    children: (
      <table className="app-table">
        <thead>
          <tr>
            <th>Category</th>
            <th className="num">Assigned</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Food</td>
            <td className="num">£300.00</td>
          </tr>
        </tbody>
      </table>
    ),
  },
} satisfies Meta<typeof PageTable>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
