import { App } from 'antd';
import { useEffect, type ReactNode } from 'react';
import type { NotificationInstance } from 'antd/es/notification/interface';

let notification: NotificationInstance | null = null;

export function NotificationHolder() {
  const api = App.useApp().notification;
  useEffect(() => {
    notification = api;
  }, [api]);
  return null;
}

export function notifyError(error: Error) {
  notification?.error({ title: 'Something went wrong', description: error.message, placement: 'topRight' });
}

export function notifySuccess(message: string) {
  notification?.success({ title: message, placement: 'topRight' });
}

export const notices = {
  show({ key, title, description }: { key: string; title: string; description: ReactNode }) {
    notification?.info({ key, title, description, duration: 0, placement: 'topRight' });
  },
  hide(key: string) {
    notification?.destroy(key);
  },
};
