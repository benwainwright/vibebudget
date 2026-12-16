import { App } from 'antd';
import { useEffect, type ReactNode } from 'react';
import type { NotificationInstance } from 'antd/es/notification/interface';

let notification: NotificationInstance | null = null;

/** Lets notices use the app's theme. Rendered once, inside the app. */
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

/** Notices that stay until they're hidden, such as the pot moves waiting to be made. */
export const notices = {
  show({ key, title, description }: { key: string; title: string; description: ReactNode }) {
    notification?.info({ key, title, description, duration: 0, closeIcon: false, placement: 'topRight' });
  },
  hide(key: string) {
    notification?.destroy(key);
  },
};
