import { tip } from '#src/lib/tip.ts';
import { PlainButton } from '#src/components/core/PlainButton.tsx';
import { Typography } from 'antd';
import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { shortTargetText, targetText } from './target-text.ts';
import type { useTargetEditor } from '#src/components/domain/targets/TargetEditor/useTargetEditor.ts';
import type { Properties } from '#src/components/domain/targets/TargetEditor/types.ts';

type TargetButtonProperties = Readonly<
  Pick<ReturnType<typeof useTargetEditor>, 'setShown' | 'setOpened' | 'toGo'> &
    Pick<Properties, 'name' | 'disabled' | 'rule' | 'snoozed' | 'givenUp'>
>;

export function TargetButton({
  setShown,
  setOpened,
  toGo,
  name,
  disabled,
  rule,
  snoozed,
  givenUp,
}: TargetButtonProperties) {
  const said = rule && { rule, snoozed, toGo, givenUp };
  return (
    <PlainButton
      {...tip(said ? targetText(said) : undefined)}
      disabled={disabled}
      onClick={() => {
        setShown(true);
        setOpened(true);
      }}
    >
      <Typography.Text
        type={rule && toGo === 0 && !snoozed ? 'success' : 'secondary'}
        style={{
          fontSize: '0.75rem',
          textDecoration: rule === null ? undefined : 'underline dotted',
        }}
      >
        {said ? shortTargetText(said) : 'Set target'}
      </Typography.Text>
      <SpokenOnly>{said ? `, target for ${name}` : ` for ${name}`}</SpokenOnly>
    </PlainButton>
  );
}
