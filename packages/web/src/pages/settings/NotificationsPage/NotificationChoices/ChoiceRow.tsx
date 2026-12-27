import { valueFor } from '@budget/core';
import { Muted } from '#src/components/core/Muted.tsx';
import { ChoiceCell } from './ChoiceCell.tsx';
import type { KINDS } from './kinds.ts';
import type { useNotificationChoices } from './useNotificationChoices.ts';

interface ChoiceRowProperties extends Readonly<
  Pick<ReturnType<typeof useNotificationChoices>, 'settings' | 'isReady' | 'change'>
> {
  readonly described: (typeof KINDS)[number];
}

export function ChoiceRow({
  described: { kind, label, about },
  settings,
  isReady,
  change,
}: ChoiceRowProperties) {
  const { notify, badge } = valueFor(settings, kind);
  return (
    <tr>
      <th scope="row">
        <div>{label}</div>
        <Muted small>{about}</Muted>
      </th>
      <ChoiceCell
        label={`Notify: ${label}`}
        isOn={notify}
        isReady={isReady}
        onChange={(isOn) => {
          change(kind, { notify: isOn });
        }}
      />
      <ChoiceCell
        label={`Badge: ${label}`}
        isOn={badge}
        isReady={isReady}
        onChange={(isOn) => {
          change(kind, { badge: isOn });
        }}
      />
    </tr>
  );
}
