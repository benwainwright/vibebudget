import { useState } from 'react';
import { isCashSetAside, type Account } from '@budget/core';

export function useWithdrawalsFrom(account: Pick<Account, 'type' | 'onBudget'>, saved: string | null) {
  const [withdrawalsFrom, setWithdrawalsFrom] = useState(saved);
  return {
    withdrawals: { isShown: isCashSetAside(account), withdrawalsFrom, setWithdrawalsFrom },
    saving: account.type === 'cash' ? withdrawalsFrom : null,
  };
}
