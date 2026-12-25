import styles from './Dragged.module.css';
import { HolderOutlined } from '@ant-design/icons';

interface DraggedProperties {
  readonly name: string | undefined;
}

export function Dragged({ name }: DraggedProperties) {
  return (
    <div className={styles['dragOverlay']}>
      <HolderOutlined aria-hidden />
      {name}
    </div>
  );
}
