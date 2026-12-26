import { LoadFailed } from '#src/components/LoadFailed/LoadFailed.tsx';
import { Card } from 'antd';
import { Muted } from '#src/components/Muted.tsx';
import { ChoiceRow } from './ChoiceRow.tsx';
import { KINDS } from './kinds.ts';
import styles from './NotificationChoices.module.css';
import { useNotificationChoices } from './useNotificationChoices.ts';

export function NotificationChoices() {
  const { settings, isReady, error, change } = useNotificationChoices();
  return (
    <>
      <Card title="What to tell you about">
        <table className={styles['choices']}>
          <thead>
            <tr>
              <th scope="col">Kind</th>
              <th scope="col">Notify</th>
              <th scope="col">Badge</th>
            </tr>
          </thead>
          <tbody>
            {KINDS.map((described) => (
              <ChoiceRow key={described.kind} described={described} settings={settings} isReady={isReady} change={change} />
            ))}
          </tbody>
        </table>
        <Muted small>
          The badge is one number on the app’s icon, adding up the kinds you switch on. It updates while the app is open and whenever a
          notification arrives. These choices apply to every device with notifications on.
        </Muted>
      </Card>
      {error && <LoadFailed what="your notification choices" />}
    </>
  );
}
