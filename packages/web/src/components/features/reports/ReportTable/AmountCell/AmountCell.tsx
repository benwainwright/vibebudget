import { AmountOrDash } from '#src/components/domain/money/AmountOrDash.tsx';
import styles from './AmountCell.module.css';
import { Typography } from 'antd';
import { money } from '#src/lib/format.ts';
import { PlainButton } from '#src/components/core/PlainButton.tsx';

const STRONG_WEIGHT = 600;

interface AmountCellProperties {
  readonly amount: number;
  readonly strong?: boolean;
  readonly press?: { readonly label: string; readonly open: () => void } | undefined;
}

export function AmountCell({ amount, strong = false, press }: AmountCellProperties) {
  if (amount === 0) {
    return (
      <td
        className="num"
        style={{ fontWeight: strong ? STRONG_WEIGHT : undefined, color: 'rgba(0,0,0,0.6)' }}
      >
        <AmountOrDash amount={0} />
      </td>
    );
  }
  const text =
    amount < 0 ? <Typography.Text type="danger">{money(amount)}</Typography.Text> : money(amount);
  return (
    <td className="num" style={{ fontWeight: strong ? STRONG_WEIGHT : undefined }}>
      {press ? (
        <PlainButton
          className={styles['reportAmount']}
          aria-label={`${press.label}: ${money(amount)}`}
          onClick={press.open}
        >
          {text}
        </PlainButton>
      ) : (
        text
      )}
    </td>
  );
}
