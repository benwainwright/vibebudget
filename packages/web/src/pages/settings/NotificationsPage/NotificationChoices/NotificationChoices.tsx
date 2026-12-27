import { CardTitle } from '#src/components/core/CardTitle.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Card } from 'antd';
import { HowThisWorks } from '#src/components/core/HowThisWorks/HowThisWorks.tsx';
import { SavedNote } from '#src/components/core/SavedNote/SavedNote.tsx';
import { ChoiceRow } from './ChoiceRow.tsx';
import { KINDS } from './kinds.ts';
import styles from './NotificationChoices.module.css';
import { useNotificationChoices } from './useNotificationChoices.ts';

export function NotificationChoices() {
  const { settings, isReady, error, saving, change } = useNotificationChoices();
  return (
    <>
      <Card
        title={<CardTitle>What to tell you about</CardTitle>}
        extra={<SavedNote saving={saving} />}
      >
        <table aria-label="What to tell you about" className={styles['choices']}>
          <thead>
            <tr>
              <th scope="col">Kind</th>
              <th scope="col">Notify</th>
              <th scope="col">Badge</th>
            </tr>
          </thead>
          <tbody>
            {KINDS.map((described) => (
              <ChoiceRow
                key={described.kind}
                described={described}
                settings={settings}
                isReady={isReady}
                change={change}
              />
            ))}
          </tbody>
        </table>
        <HowThisWorks>
          The badge is one number on the app’s icon, adding up the kinds you switch on. It updates
          while the app is open and whenever a notification arrives. These choices apply to every
          device with notifications on.
        </HowThisWorks>
      </Card>
      {error && <LoadFailed what="your notification choices" />}
    </>
  );
}
