import { tip } from '#src/lib/tip.ts';
import { Flex, Button } from 'antd';
import { RollbackOutlined } from '@ant-design/icons';
import { removeScenarioTarget } from '@budget/core';
import type { useScenarioCell } from './useScenarioCell.ts';
import type { ScenarioCellProperties } from './ScenarioCell.tsx';

type TargetButtonsProperties = Readonly<
  Pick<ReturnType<typeof useScenarioCell>, 'own' | 'setTarget' | 'rule'> &
    Pick<ScenarioCellProperties, 'onChange' | 'overlay'>
>;

export function TargetButtons({
  own,
  setTarget,
  rule,
  onChange,
  overlay,
}: TargetButtonsProperties) {
  return (
    <Flex gap={4}>
      {own && (
        <Button
          type="text"
          icon={<RollbackOutlined aria-hidden />}
          aria-label="Put the target back"
          {...tip('Put back as it was')}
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
  );
}
