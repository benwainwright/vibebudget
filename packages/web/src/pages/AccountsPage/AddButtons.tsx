import { Button } from 'antd';
import { WalletOutlined, PlusOutlined, BankOutlined } from '@ant-design/icons';
import type { useAccountsPage } from './useAccountsPage.ts';

type AddButtonsProperties = Readonly<Pick<ReturnType<typeof useAccountsPage>, 'setAdding' | 'navigate' | 'isLinkable' | 'isLinked'>>;

export function AddButtons({ setAdding, navigate, isLinkable, isLinked }: AddButtonsProperties) {
  const add = (what: 'cash' | 'account') => () => {
    setAdding(what);
  };
  return (
    <>
      <Button icon={<WalletOutlined aria-hidden />} onClick={add('cash')}>
        Add cash
      </Button>
      <Button type={isLinked ? 'primary' : 'default'} icon={<PlusOutlined aria-hidden />} onClick={add('account')}>
        Add account
      </Button>
      <Button
        type={isLinked ? 'default' : 'primary'}
        icon={<BankOutlined aria-hidden />}
        onClick={() => void navigate('/settings/accounts/link')}
        disabled={!isLinkable}
      >
        Link Monzo
      </Button>
    </>
  );
}
