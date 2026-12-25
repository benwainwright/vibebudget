import { App } from 'antd';
import { useEffect } from 'react';
import { holdNotification } from '../notify.ts';

export function NotificationHolder() {
  const api = App.useApp().notification;
  useEffect(() => {
    holdNotification(api);
  }, [api]);
  return null;
}
