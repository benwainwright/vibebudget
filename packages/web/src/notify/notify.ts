import { messageOf } from '@budget/core';
import type { NotificationInstance } from 'antd/es/notification/interface';
import { createElement, type ReactNode } from 'react';
import { UndoButton } from './UndoButton.tsx';

const holder: { notification: NotificationInstance | null } = { notification: null };

export const holdNotification = (notification: NotificationInstance) => {
  holder.notification = notification;
};

export function notifyError(error: unknown) {
  holder.notification?.error({ title: 'Something went wrong', description: messageOf(error), placement: 'topRight' });
}

export function notifySuccess(message: string) {
  holder.notification?.success({ title: message, placement: 'topRight' });
}

export function notifyUndoable(message: string, undo: () => void) {
  const key = `undo-${message}`;
  const onUndo = () => {
    holder.notification?.destroy(key);
    undo();
  };
  holder.notification?.success({ key, title: message, placement: 'topRight', actions: createElement(UndoButton, { onUndo }) });
}

export function notifyInfo(message: string) {
  holder.notification?.info({ title: message, placement: 'topRight' });
}

export const notices = {
  show({ key, title, description }: { key: string; title: string; description: ReactNode }) {
    holder.notification?.info({ key, title, description, duration: 0, placement: 'topRight' });
  },
  hide(key: string) {
    holder.notification?.destroy(key);
  },
};
