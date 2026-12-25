import { PayeeTable } from './PayeeTable/PayeeTable.tsx';
import { MergePanel } from './MergePanel/MergePanel.tsx';

import { PayeeSearch } from './PayeeSearch/PayeeSearch.tsx';
import { Duplicates } from './Duplicates/Duplicates.tsx';
import { PayeeButtons } from './PayeeButtons/PayeeButtons.tsx';

import { Flex, Typography, Alert } from 'antd';
import { PageHeader } from '../../../components/PageHeader/PageHeader.tsx';

import { Muted } from '../../../components/Muted/Muted.tsx';
import { Link } from 'react-router';

import { MoreRows } from '../../../components/MoreRows/MoreRows.tsx';

import { usePayeeList } from './usePayeeList.ts';

export interface PayeesProperties {
  readonly linked: string;
}

export function Payees({ linked }: PayeesProperties) {
  const {
    payees,
    search,
    setSearch,
    searched,
    setSearched,
    selected,
    setSelected,
    merging,
    setMerging,
    checking,
    setChecking,
    similar,
    all,
    knownTags,
    isLinked,
    shown,
    drawn,
    showMore,
    chosen,
    toggle,
  } = usePayeeList({ linked });

  return (
    <Flex vertical gap={16}>
      <PageHeader
        title="Payees"
        extra={<PayeeButtons similar={similar} checking={checking} setChecking={setChecking} chosen={chosen} setMerging={setMerging} />}
      />
      <Muted>
        Choose payees that are really the same one and merge them. Their transactions get one name, and rules rename future ones as they
        arrive. You can change those rules in <Link to="/settings/rules">Rules</Link>. Tag payees to find or categorise all of a kind, as in{' '}
        <Typography.Text code>set category = Social where payee.tag = bar</Typography.Text>.
      </Muted>
      {payees.error && <Alert type="error" title={payees.error.message} />}
      <Duplicates checking={checking} similar={similar} setMerging={setMerging} />
      <PayeeSearch search={search} setSearched={setSearched} setSearch={setSearch} />
      <PayeeTable
        shown={shown}
        drawn={drawn}
        payees={payees}
        toggle={toggle}
        selected={selected}
        all={all}
        knownTags={knownTags}
        isLinked={isLinked}
        searched={searched}
      />

      <MoreRows more={drawn < shown.length} onMore={showMore} />

      <MergePanel merging={merging} setMerging={setMerging} setSelected={setSelected} />
    </Flex>
  );
}
