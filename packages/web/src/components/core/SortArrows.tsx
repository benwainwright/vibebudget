import { CaretDownOutlined, CaretUpOutlined } from '@ant-design/icons';

interface SortArrowsProperties {
  readonly direction: 'up' | 'down' | null;
}

const FAINT = 0.5;

export function SortArrows({ direction }: SortArrowsProperties) {
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', fontSize: '0.625rem', lineHeight: 0.8 }}>
      <CaretUpOutlined aria-hidden style={{ opacity: direction === 'up' ? 1 : FAINT }} />
      <CaretDownOutlined aria-hidden style={{ opacity: direction === 'down' ? 1 : FAINT }} />
    </span>
  );
}
