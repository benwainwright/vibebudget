import { Alert, type AlertProps } from 'antd';

const ROLES = { urgent: 'alert', news: 'status', standing: 'note' } as const;

interface NoticeProperties extends Omit<AlertProps, 'role'> {
  readonly kind?: keyof typeof ROLES;
}

export function Notice({ kind, type, ...rest }: Readonly<NoticeProperties>) {
  return (
    <Alert
      {...rest}
      {...(type && { type })}
      role={ROLES[kind ?? (type === 'error' ? 'urgent' : 'standing')]}
    />
  );
}
