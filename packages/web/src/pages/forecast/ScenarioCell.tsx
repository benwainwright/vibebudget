import {
  formatMonth,
  isShortTarget,
  paymentsIn,
  removePayment,
  removeScenarioTarget,
  restoreSchedule,
  savePayment,
  scenarioMonth,
  scenarioTargetIn,
  setScenarioSnooze,
  setScenarioTarget,
  stopSchedule,
  type Month,
  type RecurringTransaction,
  type ScenarioCell as Cell,
  type ScenarioOverlay,
  type TargetRule,
} from '@budget/core';
import { DeleteOutlined, EditOutlined, PlusOutlined, RollbackOutlined } from '@ant-design/icons';
import { Button, Flex, Typography } from 'antd';
import { useState } from 'react';
import { SlideIn } from '../../components/SlideIn.tsx';
import { describeTarget, Snooze, TargetForm } from '../../components/TargetEditor.tsx';
import { dayMonth, money } from '../../format.ts';
import { frequencyLabel } from '../../labels.ts';
import { Amount, CardTitle, Muted, SwitchField } from '../../ui.tsx';
import { blankPayment, cellPayments, standIn, type Base, type CellPayment } from './scenario.ts';
import { ScenarioPaymentForm, type EditedPayment } from './ScenarioPaymentForm.tsx';

export interface Change {
  base: Base;
  overlay: ScenarioOverlay;
  onChange: (overlay: ScenarioOverlay) => void;
}

/** What a category's month is made of in a scenario: its target and the payments out of it, each of which can be changed. */
export function ScenarioCell({
  base,
  overlay,
  applied,
  categoryId,
  month,
  onChange,
}: Change & {
  /** The schedules as the scenario has them. */
  applied: readonly RecurringTransaction[];
  /** Null for the payments that aren't in a category. */
  categoryId: string | null;
  month: Month;
}) {
  const [target, setTarget] = useState(false);
  const [edited, setEdited] = useState<EditedPayment | null>(null);
  const planned = scenarioMonth(base, overlay, month, base.today);
  const cell = categoryId === null ? null : (planned.cells.get(categoryId) as Cell);
  const rule = cell?.line.targetRule ?? null;
  const own = categoryId === null ? null : scenarioTargetIn(overlay, categoryId, month);
  const list = cellPayments(base, overlay, applied, categoryId, month);
  const first = `${month}-01` > base.today ? `${month}-01` : base.today;

  const add = (kind: 'recurring' | 'one-off') => {
    setEdited({
      kind,
      payment: blankPayment({ categoryId, date: first, frequency: kind === 'one-off' ? 'once' : 'monthly' }),
      replaces: null,
      month,
      target: rule && { rule, short: isShortTarget(rule) },
    });
  };
  const edit = (item: CellPayment) => {
    if (item.kind === 'own') {
      const { payment } = item;
      setEdited({
        kind: payment.frequency === 'once' ? 'one-off' : 'recurring',
        payment,
        replaces: base.recurring.find((schedule) => schedule.id === payment.recurringId) ?? null,
        month,
        target: payment.recurringId === null && rule ? { rule, short: isShortTarget(rule) } : null,
      });
    } else {
      const { schedule, payments } = item;
      setEdited({
        kind: schedule.frequency === 'once' ? 'one-off' : 'recurring',
        payment: standIn(schedule, payments[0]!, base.today),
        replaces: schedule,
        month,
        target: null,
      });
    }
  };

  return (
    <Flex vertical gap={24}>
      <Muted>
        Needs <strong>{money(cell ? cell.need : planned.other)}</strong> in {formatMonth(month)}.
      </Muted>
      {cell && (
        <Flex vertical gap={8}>
          <CardTitle>Target</CardTitle>
          <Flex justify="space-between" align="center" gap={12}>
            <Flex vertical>
              <Typography.Text>{rule ? describeTarget(rule) : 'No target'}</Typography.Text>
              <Muted small>
                {own ? `Changed in this scenario from ${formatMonth(own.month)}` : rule ? 'As in your budget' : ''}
                {own?.until && ` to ${formatMonth(own.until)}`}
                {cell.line.targetSnoozed && ' · snoozed this month'}
                {rule && !isShortTarget(rule) && !cell.line.targetSnoozed && ` · ${money(cell.target as number)} this month`}
              </Muted>
            </Flex>
            <Flex gap={4}>
              {own && (
                <Button
                  type="text"
                  icon={<RollbackOutlined aria-hidden />}
                  aria-label="Put the target back"
                  title="Put back as it was"
                  onClick={() => {
                    onChange(removeScenarioTarget(overlay, own));
                  }}
                />
              )}
              <Button
                onClick={() => {
                  setTarget(true);
                }}
              >
                {rule ? 'Change target' : 'Set target'}
              </Button>
            </Flex>
          </Flex>
        </Flex>
      )}
      <Flex vertical gap={8}>
        <CardTitle>Payments</CardTitle>
        {list.length === 0 && <Muted>None this month.</Muted>}
        {list.map((item) => (
          <PaymentRow
            key={item.kind === 'own' ? item.payment.id : item.schedule.id}
            item={item}
            month={month}
            today={base.today}
            onEdit={() => {
              edit(item);
            }}
            onRemove={() => {
              onChange(item.kind === 'own' ? removePayment(overlay, item.payment.id) : stopSchedule(overlay, item.schedule, month));
            }}
            onPutBack={(recurringId) => {
              onChange(restoreSchedule(overlay, recurringId));
            }}
          />
        ))}
        <Flex gap={8} wrap>
          <Button
            icon={<PlusOutlined aria-hidden />}
            onClick={() => {
              add('recurring');
            }}
          >
            Recurring payment
          </Button>
          <Button
            icon={<PlusOutlined aria-hidden />}
            onClick={() => {
              add('one-off');
            }}
          >
            One-off payment
          </Button>
        </Flex>
      </Flex>
      {cell && (
        <SlideIn
          open={target}
          title={`Target for ${cell.line.name}`}
          onClose={() => {
            setTarget(false);
          }}
        >
          <ScenarioTarget
            base={base}
            overlay={overlay}
            cell={cell}
            month={month}
            onClose={() => {
              setTarget(false);
            }}
            onChange={(next) => {
              setTarget(false);
              onChange(next);
            }}
          />
        </SlideIn>
      )}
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

/** Slides in to add or change a payment. */
export function PaymentPanel({ edited, base, overlay, onChange, onClose }: Change & { edited: EditedPayment | null; onClose: () => void }) {
  const isNew = edited && edited.payment.name === '' && edited.replaces === null;
  const what = edited?.kind === 'income' ? 'income' : edited?.kind === 'one-off' ? 'one-off payment' : 'recurring payment';
  return (
    <SlideIn open={edited !== null} title={isNew ? `Add ${what}` : `Change ${String(edited?.payment.name)}`} onClose={onClose}>
      {edited && (
        <ScenarioPaymentForm
          key={edited.payment.id}
          edited={edited}
          today={base.today}
          onCancel={onClose}
          onSave={(payment) => {
            onClose();
            onChange(savePayment(overlay, payment, edited.replaces, edited.month));
          }}
        />
      )}
    </SlideIn>
  );
}

/** One payment of a month, with what can be done to it. */
function PaymentRow({
  item,
  month,
  today,
  onEdit,
  onRemove,
  onPutBack,
}: {
  item: CellPayment;
  month: Month;
  today: string;
  onEdit: () => void;
  onRemove: () => void;
  onPutBack: (recurringId: string) => void;
}) {
  const { kind, payments } = item;
  const { name, frequency } = kind === 'own' ? item.payment : item.schedule;
  const replaced = kind === 'own' ? item.payment.recurringId : kind === 'real' ? null : item.schedule.id;
  const amounts = payments.map((payment) => payment.amount);
  const amount = amounts.some((each) => each === null) ? null : amounts.reduce<number>((sum, each) => sum + (each as number), 0);
  // What has gone by can't be changed.
  const past = frequency === 'once' && payments.every((payment) => payment.date < today);
  const note = {
    real: '',
    stopping: ' · stops or changes later',
    stopped: ' · removed',
    own: replaced ? ' · changed' : ' · only in this scenario',
  };
  return (
    <Flex justify="space-between" align="center" gap={8} data-testid={`payment-${name}`}>
      <Flex vertical style={{ minWidth: 0 }}>
        <Typography.Text delete={kind === 'stopped'}>{name}</Typography.Text>
        <Muted small>
          {frequencyLabel(frequency)} · {payments.map((payment) => dayMonth(payment.date)).join(', ')}
          {note[kind]}
        </Muted>
      </Flex>
      <Flex align="center" gap={4}>
        {amount === null ? <Muted>Any amount</Muted> : kind === 'stopped' ? <Muted>{money(0)}</Muted> : <Amount value={amount} />}
        {replaced && (
          <Button
            type="text"
            icon={<RollbackOutlined aria-hidden />}
            aria-label={`Put ${name} back`}
            title="Put back as in your budget"
            onClick={() => {
              onPutBack(replaced);
            }}
          />
        )}
        {(kind === 'own' || kind === 'real') && !past && (
          <>
            <Button type="text" icon={<EditOutlined aria-hidden />} aria-label={`Change ${name}`} title="Change" onClick={onEdit} />
            <Button
              type="text"
              icon={<DeleteOutlined aria-hidden />}
              aria-label={`Remove ${name}`}
              title={kind === 'own' || frequency === 'once' ? 'Remove' : `Remove from ${formatMonth(month)} on`}
              onClick={onRemove}
            />
          </>
        )}
      </Flex>
    </Flex>
  );
}

/** Sets a category's target in a scenario, from a month on or in just that one. */
function ScenarioTarget({
  base,
  overlay,
  cell: { line },
  month,
  onClose,
  onChange,
}: Change & { cell: Cell; month: Month; onClose: () => void }) {
  const own = scenarioTargetIn(overlay, line.id, month);
  const [just, setJust] = useState(own?.until === month);
  const save = (rule: TargetRule | { amount: null }) => {
    onChange(
      setScenarioTarget(overlay, {
        ...(line.targetRule ?? { kind: 'monthly', mode: 'refill', dueDate: null, repeat: true, every: 1, unit: 'month' }),
        ...rule,
        categoryId: line.id,
        month,
        until: rule.amount !== null && just && isShortTarget(rule) ? month : null,
      }),
    );
  };
  return (
    <>
      {line.targetRule && (
        <Snooze
          month={month}
          rule={line.targetRule}
          snoozed={line.targetSnoozed}
          onChange={(snoozed) => {
            onChange(setScenarioSnooze(overlay, base.budget, line.id, month, snoozed));
          }}
        />
      )}
      <TargetForm
        month={month}
        rule={line.targetRule}
        setHere={own?.month === month}
        extra={(short) =>
          short && (
            <SwitchField
              label={`Just ${formatMonth(month)}`}
              description="Then it goes back to what it was."
              checked={just}
              onChange={setJust}
            />
          )
        }
        onCancel={onClose}
        onDelete={
          line.targetRule
            ? () => {
                save({ amount: null });
              }
            : undefined
        }
        onSave={save}
      />
    </>
  );
}

/** Whether a schedule has a payment in any of the months from this one. */
export const nextIn = (schedule: RecurringTransaction, months: readonly Month[], today: string) =>
  months.flatMap((month) => paymentsIn(schedule, month)).find((payment) => payment.date >= today) ?? null;
