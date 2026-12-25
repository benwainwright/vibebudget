import {
  addMonths,
  INCOME_CATEGORY_ID,
  monthOf,
  monthRange,
  removePayment,
  restoreSchedule,
  scenarioId,
  stopSchedule,
  type RecurringTransaction,
} from '@budget/core';
import { DeleteOutlined, EditOutlined, PlusOutlined, RollbackOutlined } from '@ant-design/icons';
import { Button, Flex, Typography } from 'antd';
import { useState } from 'react';
import { formatDate, money } from '../../format.ts';
import { frequencyLabel } from '../../labels.ts';
import { CardTitle, Muted } from '../../ui.tsx';
import { nextIn, PaymentPanel, type Change } from './ScenarioCell.tsx';
import { blankPayment, isIncome, standIn } from './scenario.ts';
import type { EditedPayment } from './ScenarioPaymentForm.tsx';

/** How far ahead to look for an income's next payment: enough for one that comes round every five years. */
const AHEAD_MONTHS = 60;

/** The money coming in to a scenario: the budget's own, and what the scenario adds or changes. */
export function ScenarioIncome({ base, overlay, applied, onChange }: Change & { applied: readonly RecurringTransaction[] }) {
  const [edited, setEdited] = useState<EditedPayment | null>(null);
  const { today } = base;
  const months = monthRange(monthOf(today), addMonths(monthOf(today), AHEAD_MONTHS));
  const edit = (fields: Pick<EditedPayment, 'payment' | 'replaces'>) => {
    setEdited({ kind: 'income', month: null, target: null, ...fields });
  };
  const real = base.recurring.filter(isIncome).flatMap((schedule) => {
    const next = nextIn(schedule, months, today);
    if (!next) return [];
    const stop = overlay.stopped.find((each) => each.recurringId === schedule.id);
    const left = nextIn(applied.find((each) => each.id === schedule.id) as RecurringTransaction, months, today);
    const replaced = overlay.payments.some((payment) => payment.recurringId === schedule.id);
    // Once something else has taken its place from the start, only that shows.
    return replaced && !left ? [] : [{ schedule, next, stop, left }];
  });
  const own = overlay.payments.filter((payment) => payment.amount > 0);
  return (
    <Flex vertical gap={8}>
      <Flex align="center" gap={12} wrap>
        <CardTitle>Income</CardTitle>
        <Button
          size="small"
          icon={<PlusOutlined aria-hidden />}
          onClick={() => {
            edit({ payment: blankPayment({ date: today, categoryId: INCOME_CATEGORY_ID }), replaces: null });
          }}
        >
          Add income
        </Button>
      </Flex>
      {real.length + own.length === 0 && <Muted>No income is scheduled.</Muted>}
      <div className="scenario-incomes">
        {real.map(({ schedule, next, stop, left }) => (
          <Income
            key={schedule.id}
            name={schedule.name}
            amount={schedule.amount}
            detail={
              !stop
                ? `${frequencyLabel(schedule.frequency)}, next on ${formatDate(next.date)}`
                : left
                  ? `${frequencyLabel(schedule.frequency)}, until ${formatDate(stop.from)}`
                  : 'Removed'
            }
            gone={stop !== undefined && !left}
            onEdit={
              stop
                ? undefined
                : () => {
                    edit({ payment: standIn(schedule, next, today), replaces: schedule });
                  }
            }
            onRemove={
              stop
                ? undefined
                : () => {
                    onChange(stopSchedule(overlay, schedule, null));
                  }
            }
            onPutBack={
              stop
                ? () => {
                    onChange(restoreSchedule(overlay, schedule.id));
                  }
                : undefined
            }
          />
        ))}
        {own.map((payment) => {
          const { id, name, amount, frequency, recurringId } = payment;
          const next = nextIn(applied.find((each) => each.id === scenarioId(payment)) as RecurringTransaction, months, today);
          return (
            <Income
              key={id}
              name={name}
              amount={amount}
              changed
              detail={next ? `${frequencyLabel(frequency)}, from ${formatDate(next.date)}` : 'Nothing more to come'}
              onEdit={() => {
                edit({ payment, replaces: base.recurring.find((each) => each.id === recurringId) ?? null });
              }}
              onRemove={() => {
                onChange(removePayment(overlay, id));
              }}
              onPutBack={
                recurringId === null
                  ? undefined
                  : () => {
                      onChange(restoreSchedule(overlay, recurringId));
                    }
              }
            />
          );
        })}
      </div>
      <PaymentPanel
        edited={edited}
        base={base}
        overlay={overlay}
        onChange={onChange}
        onClose={() => {
          setEdited(null);
        }}
      />
    </Flex>
  );
}

/** One income, with what can be done to it. */
function Income({
  name,
  amount,
  detail,
  changed = false,
  gone = false,
  onEdit,
  onRemove,
  onPutBack,
}: {
  name: string;
  amount: number | null;
  detail: string;
  changed?: boolean;
  gone?: boolean;
  onEdit?: () => void;
  onRemove?: () => void;
  onPutBack?: () => void;
}) {
  return (
    <div className={changed || gone ? 'scenario-income scenario-changed' : 'scenario-income'} data-testid={`income-${name}`}>
      <Flex vertical style={{ minWidth: 0, flex: 1 }}>
        <Typography.Text delete={gone}>
          {name} <strong>{amount === null ? 'any amount' : money(amount)}</strong>
        </Typography.Text>
        <Muted small>{detail}</Muted>
      </Flex>
      {onPutBack && (
        <Button
          type="text"
          size="small"
          icon={<RollbackOutlined aria-hidden />}
          aria-label={`Put ${name} back`}
          title="Put back as in your budget"
          onClick={onPutBack}
        />
      )}
      {onEdit && (
        <Button
          type="text"
          size="small"
          icon={<EditOutlined aria-hidden />}
          aria-label={`Change ${name}`}
          title="Change"
          onClick={onEdit}
        />
      )}
      {onRemove && (
        <Button
          type="text"
          size="small"
          icon={<DeleteOutlined aria-hidden />}
          aria-label={`Remove ${name}`}
          title="Remove"
          onClick={onRemove}
        />
      )}
    </div>
  );
}
