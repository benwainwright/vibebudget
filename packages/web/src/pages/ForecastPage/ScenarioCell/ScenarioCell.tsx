import { ScenarioTargetPanel } from './ScenarioTargetPanel.tsx';
import { CellPayments } from './CellPayments.tsx';

import { CellTarget } from './CellTarget.tsx';

import { type Base } from '../scenario/scenario.ts';
import { type ScenarioOverlay, type RecurringTransaction, type Month, formatMonth } from '@budget/core';

import { Flex } from 'antd';
import { Muted } from '../../../components/Muted.tsx';
import { money } from '../../../lib/format.ts';

import { PaymentPanel } from '../PaymentPanel.tsx';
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
  const { edited, stopEditing, need, cell, ...details } = useScenarioCell({ base, overlay, applied, categoryId, month });
  const scenario = { base, overlay, onChange };
  return (
    <Flex vertical gap={24}>
      <Muted>
        Needs <strong>{money(need)}</strong> in {formatMonth(month)}.
      </Muted>
      {cell && <CellTarget {...details} {...scenario} cell={cell} />}
      <CellPayments {...details} {...scenario} month={month} />
      {cell && <ScenarioTargetPanel {...details} {...scenario} month={month} cell={cell} />}
      <PaymentPanel edited={edited} {...scenario} onClose={stopEditing} />
    </Flex>
  );
}
