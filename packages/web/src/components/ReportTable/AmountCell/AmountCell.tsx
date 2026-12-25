import styles from './AmountCell.module.css';
import { money } from '#src/lib/format.ts';
import { PlainButton } from '#src/components/PlainButton.tsx';

const STRONG_WEIGHT = 600;

interface AmountCellProperties {
  readonly amount: number;
  readonly strong?: boolean;
  readonly press?: { readonly label: string; readonly open: () => void } | undefined;
}

export function AmountCell({ amount, strong = false, press }: AmountCellProperties) {
  if (amount === 0) {
    return (
      <td className="num" style={{ fontWeight: strong ? STRONG_WEIGHT : undefined, color: 'rgba(0,0,0,0.45)' }}>
        –
      </td>
    );
  }
  const text = money(amount);
  return (
    <td className="num" style={{ fontWeight: strong ? STRONG_WEIGHT : undefined }}>
      {press ? (
        <PlainButton className={styles['reportAmount']} aria-label={`${press.label}: ${text}`} onClick={press.open}>
          {text}
        </PlainButton>
      ) : (
        text
      )}
    </td>
  );
}
