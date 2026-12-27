import { ButtonLink } from '#src/components/core/ButtonLink/ButtonLink.tsx';
import { Button } from 'antd';
import { WalletOutlined, PlusOutlined, BankOutlined } from '@ant-design/icons';
import type { useAccountsPage } from './useAccountsPage.ts';

type AddButtonsProperties = Readonly<
  Pick<ReturnType<typeof useAccountsPage>, 'setAdding' | 'isLinkable' | 'isLinked'>
>;

export function AddButtons({ setAdding, isLinkable, isLinked }: AddButtonsProperties) {
  const add = (what: 'cash' | 'account') => () => {
    setAdding(what);
  };
  return (
    <>
      <Button icon={<WalletOutlined aria-hidden />} onClick={add('cash')}>
        Add cash
      </Button>
      <Button
        type={isLinked ? 'primary' : 'default'}
        icon={<PlusOutlined aria-hidden />}
        onClick={add('account')}
      >
        Add account
      </Button>
      <ButtonLink
        to="/settings/accounts/link"
        type={isLinked ? 'default' : 'primary'}
        icon={<BankOutlined aria-hidden />}
        disabled={!isLinkable}
      >
        Link Monzo
      </ButtonLink>
    </>
  );
}
