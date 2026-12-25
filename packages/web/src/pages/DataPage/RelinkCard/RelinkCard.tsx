import { Card } from 'antd';
import { CardTitle } from '../../../components/CardTitle/CardTitle.tsx';
import { Link } from 'react-router';

export function RelinkCard() {
  return (
    <Card title={<CardTitle>3. Link Monzo again</CardTitle>}>
      <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <li>
          On <Link to="/accounts">Accounts</Link>, link Monzo again. An account it recognises picks up where the export left off, so nothing
          comes in twice.
        </li>
        <li>
          Moving money between Monzo pots is switched off by the import. Switch it back on in <Link to="/settings/pots">Monzo pots</Link>{' '}
          when you’re ready.
        </li>
      </ul>
    </Card>
  );
}
