import { notifications } from '@mantine/notifications';

export function notifyError(error: Error) {
  notifications.show({ color: 'red', title: 'Something went wrong', message: error.message });
}

export function notifySuccess(message: string) {
  notifications.show({ color: 'teal', message });
}
