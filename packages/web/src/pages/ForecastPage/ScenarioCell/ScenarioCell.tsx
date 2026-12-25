import { type Base, cellPayments, blankPayment, type CellPayment, standIn } from '../scenario/scenario.ts';
import {
  type ScenarioOverlay,
  type RecurringTransaction,
  type Month,
  scenarioMonth,
  type ScenarioCell as Cell,
  scenarioTargetIn,
  isShortTarget,
  formatMonth,
  removeScenarioTarget,
  removePayment,
  stopSchedule,
  restoreSchedule,
} from '@budget/core';
import { useState } from 'react';
import type { EditedPayment } from '../ScenarioPaymentForm/ScenarioPaymentForm.tsx';
import { Flex, Typography, Button } from 'antd';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { money } from '../../../lib/format.ts';
import { CardTitle } from '../../../components/CardTitle/CardTitle.tsx';
import { describeTarget } from '../../../lib/describe-target.ts';
import { RollbackOutlined, PlusOutlined } from '@ant-design/icons';
import { PaymentRow } from './PaymentRow/PaymentRow.tsx';
import { SlideIn } from '../../../components/SlideIn/SlideIn.tsx';
import { ScenarioTarget } from './ScenarioTarget/ScenarioTarget.tsx';
import { PaymentPanel } from '../PaymentPanel/PaymentPanel.tsx';

export interface Change {
  base: Base;
  overlay: ScenarioOverlay;
  onChange: (overlay: ScenarioOverlay) => void;
}

export function ScenarioCell({
  base,
  overlay,
  applied,
  categoryId,
  month,
  onChange,
}: Change & {
  applied: readonly RecurringTransaction[];
  categoryId: string | null;
  month: Month;
}) {
  const [target, setTarget] = useState(false);
  const [edited, setEdited] = useState<EditedPayment | null>(null);
  const planned = scenarioMonth({ base, overlay, month, today: base.today });
  const cell = categoryId === null ? null : (planned.cells.get(categoryId) as Cell);
  const rule = cell?.line.targetRule ?? null;
  const own = categoryId === null ? null : scenarioTargetIn({ overlay, categoryId, month });
  const list = cellPayments({ base, overlay, applied, categoryId, month });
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
        payment: standIn({ schedule, paymentChange: payments[0]!, today: base.today }),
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
              onChange(
                item.kind === 'own' ? removePayment(overlay, item.payment.id) : stopSchedule({ overlay, schedule: item.schedule, month }),
              );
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
