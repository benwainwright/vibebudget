import type { Meta, StoryObj } from '@storybook/react-vite';
import { PayeeTags } from '#src/components/domain/payees/PayeeTags/PayeeTags.tsx';

const CORNER_SHOP = { name: 'Corner Shop', count: 4, lastDate: '2026-12-02', renamedFrom: 0, tags: ['food'] };

const meta = {
  component: PayeeTags,
  args: { payee: CORNER_SHOP, known: ['food', 'home'], autoFocus: false },
} satisfies Meta<typeof PayeeTags>;

export default meta;

type Story = StoryObj<typeof meta>;

export const InAList: Story = {};

export const Boxed: Story = { args: { isBoxed: true } };

export const Untagged: Story = { args: { payee: { ...CORNER_SHOP, tags: [] } } };
