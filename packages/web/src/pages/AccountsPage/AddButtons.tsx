import { Button } from 'antd';
import { WalletOutlined, PlusOutlined, BankOutlined } from '@ant-design/icons';
import type { useAccountsPage } from './useAccountsPage.ts';

type AddButtonsProperties = Readonly<Pick<ReturnType<typeof useAccountsPage>, 'setAdding' | 'navigate' | 'isLinkable'>>;

export function AddButtons({ setAdding, navigate, isLinkable }: AddButtonsProperties) {
  return (
    <>
      <Button
        icon={<WalletOutlined aria-hidden />}
        onClick={() => {
          setAdding('cash');
        }}
      >
        Add cash
      </Button>
      <Button
        icon={<PlusOutlined aria-hidden />}
        onClick={() => {
          setAdding('account');
        }}
      >
        Add account
      </Button>
      <Button
        type="primary"
        icon={<BankOutlined aria-hidden />}
        onClick={() => void navigate('/settings/accounts/link')}
        disabled={!isLinkable}
      >
        Link Monzo
      </Button>
    </>
  );
}
