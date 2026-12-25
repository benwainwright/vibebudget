import { PlainButton } from '../../PlainButton/PlainButton.tsx';
import { Typography } from 'antd';
import { targetText } from './target-text.ts';
import type { useTargetEditor } from '../useTargetEditor.ts';
import type { Properties } from '../types.ts';

type TargetButtonProperties = Readonly<
  Pick<ReturnType<typeof useTargetEditor>, 'setShown' | 'setOpened' | 'toGo'> & Pick<Properties, 'name' | 'disabled' | 'rule' | 'snoozed'>
>;

export function TargetButton({ setShown, setOpened, toGo, name, disabled, rule, snoozed }: TargetButtonProperties) {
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
        {targetText({ rule, snoozed, toGo })}
      </Typography.Text>
    </PlainButton>
  );
}
