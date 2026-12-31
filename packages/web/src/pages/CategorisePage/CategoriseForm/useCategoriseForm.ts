import { isCashSetAside, type ToCategorise } from '@budget/core';
import { useState } from 'react';
import { type Location, useLocation, useNavigate } from 'react-router';
import { notifySuccess } from '#src/notify/notify.ts';
import { useAccounts } from '#src/queries/use-queries.ts';
import { findNextToCategorise } from '#src/pages/CategorisePage/to-categorise.ts';
import { useCategorise } from '#src/pages/CategorisePage/useCategorise.ts';
import type { CategoriseFormProperties } from './CategoriseForm.tsx';
import { type CategoryOptionDetails, listCategoryOptionsFor } from './category-options.ts';

interface WaysOn extends Pick<CategoriseFormProperties, 'onClose'> {
  readonly open: (next: ToCategorise) => void;
}

function moveOn(next: ToCategorise | undefined, { open, onClose }: WaysOn) {
  if (next) {
    open(next);
  } else {
    onClose();
  }
}

export function useCategoriseForm({ dashboard, budget, list, item, onClose }: CategoriseFormProperties) {
  const [find, setFind] = useState('');
  const account = useAccounts().data?.find((candidate) => candidate.id === item.accountId);
  const navigate = useNavigate();
  const location: Location<unknown> = useLocation();
  const categorise = useCategorise();
  const next = findNextToCategorise(list, item);
  const isOnBudget = account?.onBudget !== false;
  const isCash = account !== undefined && isCashSetAside(account);
  const open = (other: ToCategorise) => {
    void navigate(`/categorise/${encodeURIComponent(other.key)}`, { replace: true, state: location.state });
  };
  const choose = (option: CategoryOptionDetails) => {
    categorise.mutate({ item, categoryId: option.id, isOnBudget, isCash });
    notifySuccess(`Put ${item.payee} in ${option.name}`);
    setFind('');
    moveOn(next, { open, onClose });
  };
  return {
    find,
    setFind,
    accountName: account?.name,
    options: listCategoryOptionsFor({ budget, billsDue: dashboard.billsDue, item, isOnBudget: isOnBudget && !isCash, find }),
    choose,
    next,
    open,
  };
}
