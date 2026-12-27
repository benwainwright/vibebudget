import { App } from 'antd';
import { useNoticeKey } from './useNoticeKey.ts';
import { useEffect } from 'react';
import { holdNotification } from '#src/notify/notify.ts';

export function useNotificationHolder() {
  const api = App.useApp().notification;
  useNoticeKey();
  useEffect(() => {
    holdNotification(api);
  }, [api]);
}
