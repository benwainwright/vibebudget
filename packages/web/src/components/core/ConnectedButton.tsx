import { Button, type ButtonProps } from 'antd';
import { addTip } from '#src/lib/tip.ts';
import { useIsOnline } from '#src/lib/useIsOnline.ts';

interface ConnectedButtonProperties extends ButtonProps {
  readonly explains?: string;
}

export function ConnectedButton({ explains, disabled = false, ...button }: Readonly<ConnectedButtonProperties>) {
  const isOnline = useIsOnline();
  return (
    <Button {...button} disabled={disabled || !isOnline} {...addTip(isOnline ? explains : 'You’re offline, and this needs a connection')} />
  );
}
