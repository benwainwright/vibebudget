import type { ConfirmBubbleProperties } from '#src/components/DeleteButton/ConfirmBubble.tsx';
import type { RowMenuItem } from '#src/components/RowMenu/useRowMenu.ts';

export type Asked = Omit<ConfirmBubbleProperties, 'onClose' | 'children'>;

export type MoreItem = Omit<RowMenuItem, 'onClick'> & ({ readonly onChoose: () => void } | { readonly ask: Asked });
