import { Button, type ButtonProps } from 'antd';
import { useButtonLink } from './useButtonLink.ts';

interface ButtonLinkProperties extends Omit<ButtonProps, 'href' | 'onClick'> {
  readonly to: string;
}

export function ButtonLink({ to, ...button }: Readonly<ButtonLinkProperties>) {
  const link = useButtonLink(to);
  return <Button {...button} {...(button.disabled !== true && link)} />;
}
