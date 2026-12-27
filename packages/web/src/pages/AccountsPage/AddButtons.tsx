import { BankOutlined, PlusOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { ButtonLink } from '#src/components/core/ButtonLink/ButtonLink.tsx';
import type { useAccountsPage } from './useAccountsPage.ts';

type AddButtonsProperties = Readonly<Pick<ReturnType<typeof useAccountsPage>, 'setAdding' | 'isLinkable' | 'isLinked'>>;

export function AddButtons({ setAdding, isLinkable, isLinked }: AddButtonsProperties) {
  const add = (what: 'cash' | 'account') => () => {
    setAdding(what);
  };
  const account = (
    <Button key="add" type={isLinked ? 'primary' : 'default'} icon={<PlusOutlined aria-hidden />} onClick={add('account')}>
      Add account
    </Button>
  );
  const linkMonzo = (
    <ButtonLink
      key="link"
      to="/settings/accounts/link"
      type={isLinked ? 'default' : 'primary'}
      icon={<BankOutlined aria-hidden />}
      disabled={!isLinkable}
    >
      Link Monzo
    </ButtonLink>
  );
  return (
    <>
      <Button icon={<PlusOutlined aria-hidden />} onClick={add('cash')}>
        Add cash
      </Button>
      {isLinked ? [linkMonzo, account] : [account, linkMonzo]}
    </>
  );
}
