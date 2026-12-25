import { ScenarioTargetPanel } from './ScenarioTargetPanel/ScenarioTargetPanel.tsx';
import { CellPayments } from './CellPayments/CellPayments.tsx';

import { CellTarget } from './CellTarget/CellTarget.tsx';

import { type Base } from '../scenario/scenario.ts';
import { type ScenarioOverlay, type RecurringTransaction, type Month, formatMonth } from '@budget/core';

import { Flex } from 'antd';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { money } from '../../../lib/format.ts';

import { PaymentPanel } from '../PaymentPanel/PaymentPanel.tsx';
import { useScenarioCell } from './useScenarioCell.ts';

export interface Change {
  readonly base: Base;
  readonly overlay: ScenarioOverlay;
  readonly onChange: (overlay: ScenarioOverlay) => void;
}

export interface ScenarioCellProperties extends Change {
  readonly applied: readonly RecurringTransaction[];
  readonly categoryId: string | null;
  readonly month: Month;
}

export function ScenarioCell({ base, overlay, applied, categoryId, month, onChange }: ScenarioCellProperties) {
  const { target, setTarget, edited, setEdited, planned, cell, rule, own, list, add, edit } = useScenarioCell({
    base,
    overlay,
    applied,
    categoryId,
    month,
  });

  return (
    <Flex vertical gap={24}>
      <Muted>
        Needs <strong>{money(cell ? cell.need : planned.other)}</strong> in {formatMonth(month)}.
      </Muted>
      {cell && <CellTarget rule={rule} own={own} setTarget={setTarget} onChange={onChange} overlay={overlay} cell={cell} />}
      <CellPayments list={list} edit={edit} add={add} month={month} base={base} onChange={onChange} overlay={overlay} />
      {cell && (
        <ScenarioTargetPanel
          target={target}
          setTarget={setTarget}
          base={base}
          overlay={overlay}
          month={month}
          onChange={onChange}
          cell={cell}
        />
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
