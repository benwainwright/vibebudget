import type { ScenarioCell as Cell } from '@budget/core';
import { Flex, Typography } from 'antd';
import { CardTitle } from '#src/components/core/CardTitle.tsx';
import { describeTarget } from '#src/lib/describe-target.ts';
import { TargetNote } from './TargetNote.tsx';
import { TargetButtons } from './TargetButtons.tsx';
import type { ScenarioCellProperties } from './ScenarioCell.tsx';
import type { useScenarioCell } from './useScenarioCell.ts';

interface CellTargetProperties
  extends
    Pick<ReturnType<typeof useScenarioCell>, 'rule' | 'own' | 'setTarget'>,
    Pick<ScenarioCellProperties, 'onChange' | 'overlay'> {
  readonly cell: Cell;
}

export function CellTarget({
  rule,
  own,
  setTarget,
  onChange,
  overlay,
  cell,
}: Readonly<CellTargetProperties>) {
  return (
    <Flex vertical gap={8}>
      <CardTitle>Target</CardTitle>
      <Flex justify="space-between" align="center" gap={12}>
        <Flex vertical>
          <Typography.Text>{rule ? describeTarget(rule) : 'No target'}</Typography.Text>
          <TargetNote own={own} rule={rule} cell={cell} />
        </Flex>
        <TargetButtons
          own={own}
          setTarget={setTarget}
          rule={rule}
          onChange={onChange}
          overlay={overlay}
        />
      </Flex>
    </Flex>
  );
}
