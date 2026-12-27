import { Flex } from 'antd';
import type { ComponentProps, ReactNode } from 'react';
import styles from './PanelForm.module.css';

interface PanelFormProperties extends Readonly<Pick<ComponentProps<'form'>, 'onSubmit' | 'aria-label'>> {
  readonly intro?: ReactNode;
  readonly buttons: ReactNode;
  readonly children: ReactNode;
}

export function PanelForm({ intro, buttons, children, ...form }: PanelFormProperties) {
  return (
    <form {...form} className={styles['form']}>
      <div className={styles['fields']}>
        {intro}
        <Flex vertical gap={16}>
          {children}
        </Flex>
      </div>
      <div className={styles['buttons']}>{buttons}</div>
    </form>
  );
}
