import type { Meta, StoryObj } from '@storybook/react-vite';
import { DataPage } from '#src/pages/DataPage/DataPage.tsx';
import { onPage } from '#stories/support/on-page.ts';

const meta = { component: DataPage, parameters: onPage({ at: '/settings/data' }) } satisfies Meta<
  typeof DataPage
>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Usual: Story = {};
