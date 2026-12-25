import type { RowContext } from '../row-context.ts';
import { PlainButton } from '../../PlainButton/PlainButton.tsx';
import { Link } from 'react-router';
import { payeeLink } from '../../../lib/search-link.ts';
import { TeamOutlined } from '@ant-design/icons';

export function PayeeName({ payee, listed, context }: { payee: string; listed: boolean; context: RowContext }) {
  if (payee === '') return null;
  return (
    <span>
      <PlainButton
        aria-label={`Show only ${payee}`}
        title={`Show only ${payee}`}
        onClick={() => {
          context.onPayee(payee);
        }}
      >
        {payee}
      </PlainButton>
      {listed && (
        <Link className="payee-link" to={payeeLink(payee)} aria-label={`Open ${payee} in Payees`} title="Open in Payees, to tag it">
          <TeamOutlined aria-hidden />
        </Link>
      )}
    </span>
  );
}
