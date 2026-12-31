import type { TargetChangeSummary } from '@budget/core';
import { Flex, Typography } from 'antd';
import { Announced } from '#src/components/core/Announced/Announced.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { SwitchField } from '#src/components/core/SwitchField.tsx';
import { describeEffect, describeFromLater, describeShort } from './describe-review.ts';

interface EffectProperties {
  readonly effect: TargetChangeSummary | undefined;
  readonly isTakingFromLater: boolean;
  readonly setIsTakingFromLater: (isTaking: boolean) => void;
}

export function Effect({ effect, isTakingFromLater, setIsTakingFromLater }: EffectProperties) {
  if (!effect) {
    return <Muted>Choose a target to change, and this says what happens to the money you’ve already assigned.</Muted>;
  }
  const lines = [...describeEffect(effect), describeShort(effect, isTakingFromLater)];
  return (
    <Flex vertical gap={12}>
      <Announced text={lines.join(' ')} />
      {lines.map((line) => (
        <Typography.Text key={line}>{line}</Typography.Text>
      ))}
      <SwitchField
        label="Take what’s missing from later months"
        description={describeFromLater(effect)}
        checked={isTakingFromLater}
        disabled={effect.fromLater.length === 0}
        onChange={setIsTakingFromLater}
      />
    </Flex>
  );
}
