import { PlainButton } from '#src/components/PlainButton.tsx';
import { Typography } from 'antd';
import { TargetText } from './TargetText.tsx';
import type { useTargetEditor } from '#src/components/TargetEditor/useTargetEditor.ts';
import type { Properties } from '#src/components/TargetEditor/types.ts';

type TargetButtonProperties = Readonly<
  Pick<ReturnType<typeof useTargetEditor>, 'setShown' | 'setOpened' | 'toGo'> &
    Pick<Properties, 'name' | 'disabled' | 'rule' | 'snoozed' | 'givenUp'>
>;

export function TargetButton({ setShown, setOpened, toGo, name, disabled, rule, snoozed, givenUp }: TargetButtonProperties) {
  return (
    <PlainButton
      aria-label={`Target for ${name}`}
      disabled={disabled}
      onClick={() => {
        setShown(true);
        setOpened(true);
      }}
    >
      <Typography.Text
        type={rule && toGo === 0 && !snoozed ? 'success' : 'secondary'}
        style={{ fontSize: 12, textDecoration: rule === null ? undefined : 'underline dotted' }}
      >
        {rule === null ? 'Set target' : <TargetText rule={rule} snoozed={snoozed} toGo={toGo} givenUp={givenUp} />}
      </Typography.Text>
    </PlainButton>
  );
}
