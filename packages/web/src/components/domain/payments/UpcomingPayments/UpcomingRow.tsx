import { clsx } from 'clsx';
import { SplitPill } from '#src/components/domain/transactions/SlimRow/SplitPill.tsx';
import { hasText, type ExpectedPayment } from '@budget/core';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { ChangedNote } from '#src/components/domain/payments/ChangedNote.tsx';
import { ChangePayment } from '#src/components/domain/payments/ChangePayment/ChangePayment.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { OverduePayment } from '#src/components/domain/payments/OverduePayment/OverduePayment.tsx';
import { SlimPill } from '#src/components/domain/transactions/SlimRow/SlimPill.tsx';
import { SlimRow } from '#src/components/domain/transactions/SlimRow/SlimRow.tsx';
import { getClause, searchLink } from '#src/lib/search-link.ts';
import type { DateDivider } from '#src/lib/date-dividers.ts';
import type { UpcomingCategory } from './useUpcomingPayments.ts';
import styles from './UpcomingRow.module.css';

interface UpcomingRowProperties {
  readonly payment: ExpectedPayment;
  readonly category: UpcomingCategory | null;
  readonly isDivided: boolean;
  readonly starts?: DateDivider | undefined;
}

const buildPillFor = ({ name, parts }: UpcomingCategory) =>
  hasText(parts) ? <SplitPill parts={parts} /> : <SlimPill color="blue">{name}</SlimPill>;

export function UpcomingRow({ payment, category, isDivided, starts }: UpcomingRowProperties) {
  const pill = category && buildPillFor(category);
  return (
    <li className={clsx(isDivided && styles['divided'])} data-starts={starts}>
      <SlimRow
        testId={`upcoming-${payment.name}`}
        date={payment.date}
        name={payment.name}
        to={searchLink(getClause('schedule', payment.name))}
        category={payment.status === 'late' ? <OverduePayment payment={payment} /> : pill}
        edit={<ChangePayment payment={payment} />}
        amount={payment.amount === null ? <Muted small>Any amount</Muted> : <Amount value={payment.amount} />}
      />
      <div className={styles['note']}>
        <ChangedNote payment={payment} />
      </div>
    </li>
  );
}
