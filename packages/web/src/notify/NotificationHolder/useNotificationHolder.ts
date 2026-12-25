import { App } from 'antd';
import { useEffect } from 'react';
import { holdNotification } from '../notify.ts';

export function useNotificationHolder() {
  const api = App.useApp().notification;
  useEffect(() => {
    holdNotification(api);
  }, [api]);
}
