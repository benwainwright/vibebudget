import { Button } from 'antd';
import { WalletOutlined, PlusOutlined, BankOutlined } from '@ant-design/icons';
import type { useAccountsPage } from './useAccountsPage.ts';

type AddButtonsProperties = Readonly<Pick<ReturnType<typeof useAccountsPage>, 'setAdding' | 'navigate' | 'bank'>>;

export function AddButtons({ setAdding, navigate, bank }: AddButtonsProperties) {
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
        onClick={() => void navigate('/accounts/link')}
        disabled={bank.data?.enabled !== true}
      >
        Link Monzo
      </Button>
    </>
  );
}
