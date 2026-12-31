import { getMessage } from '@budget/core';
import type { NotificationInstance } from 'antd/es/notification/interface';
import { createElement, type ReactNode } from 'react';
import { buildPausable } from '#src/lib/pausable.ts';
import { isUnreachable } from '#src/offline/unreachable-error.ts';
import { UndoButton } from './UndoButton.tsx';

export const UNDO_MS = 10_000;

const holder: { notification: NotificationInstance | null } = { notification: null };

export const holdNotification = (notification: NotificationInstance) => {
  holder.notification = notification;
};

export function notifyError(error: unknown) {
  if (isUnreachable(error)) {
    holder.notification?.info({ title: 'You’re offline', description: error.message, placement: 'topRight' });
    return;
  }
  holder.notification?.error({ title: 'Something went wrong', description: getMessage(error), placement: 'topRight' });
}

export function notifySuccess(message: string) {
  holder.notification?.success({ title: message, placement: 'topRight' });
}

export function notifyUndoable(message: string, undo: () => void) {
  const key = `undo-${crypto.randomUUID()}`;
  const close = () => {
    holder.notification?.destroy(key);
  };
  const timer = buildPausable(close, UNDO_MS);
  const onUndo = () => {
    timer.stop();
    close();
    undo();
  };
  const actions = createElement(UndoButton, { onUndo, timer });
  holder.notification?.success({ key, title: message, placement: 'topRight', duration: 0, actions });
}

export function notifyInfo(message: string) {
  holder.notification?.info({ title: message, placement: 'topRight' });
}

export const notices = {
  show({ key, title, description }: { key: string; title: string; description?: ReactNode }) {
    holder.notification?.info({ key, title, description, duration: 0, placement: 'topRight' });
  },
  hide(key: string) {
    holder.notification?.destroy(key);
  },
};
