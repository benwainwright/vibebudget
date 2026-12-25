import { PanelLink } from '../../PanelLink/PanelLink.tsx';
import { PlusOutlined } from '@ant-design/icons';
import type { useLayout } from '../useLayout.ts';

type AddButtonProperties = Readonly<Pick<ReturnType<typeof useLayout>, 'shownAccount' | 'close'>>;

export function AddButton({ shownAccount, close }: AddButtonProperties) {
  return (
    <PanelLink to={shownAccount ? `/add?account=${shownAccount}` : '/add'} className="fab" aria-label="Add a transaction" onClick={close}>
      <PlusOutlined aria-hidden />
    </PanelLink>
  );
}
