import type { TargetSuggestion } from '@budget/core';
import { Checkbox } from 'antd';
import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { MoneyField } from '#src/components/domain/money/MoneyField.tsx';
import { ENTER_AMOUNT } from '#src/lib/problem-texts.ts';
import type { ReviewRow, useTargetChoices } from './useTargetChoices.ts';

export interface NewTargetProperties {
  readonly row: ReviewRow;
  readonly choose: ReturnType<typeof useTargetChoices>['choose'];
}

const FIELD_WIDTH = 200;

function AmountLabel({ name, rule }: Readonly<Pick<TargetSuggestion, 'name' | 'rule'>>) {
  return (
    <>
      New target a {rule.unit}
      <SpokenOnly> for {name}</SpokenOnly>
    </>
  );
}

export function NewTarget({ row: { suggestion, isPicked, text, isWrong }, choose }: NewTargetProperties) {
  const { categoryId, name, rule } = suggestion;
  return (
    <>
      <Checkbox
        checked={isPicked}
        onChange={(event) => {
          choose(categoryId, { isPicked: event.target.checked, text });
        }}
      >
        Change this target<SpokenOnly> for {name}</SpokenOnly>
      </Checkbox>
      <MoneyField
        label={<AmountLabel name={name} rule={rule} />}
        width={FIELD_WIDTH}
        value={text}
        disabled={!isPicked}
        error={isWrong ? ENTER_AMOUNT : undefined}
        onChange={(next) => {
          choose(categoryId, { isPicked, text: next });
        }}
      />
    </>
  );
}
