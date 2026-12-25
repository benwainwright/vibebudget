import { Button } from 'antd';
import { Muted } from '../../../components/Muted.tsx';
import type { HandEntry } from './useHandEntryForm.ts';

type SaveEntryProperties = Readonly<Pick<HandEntry, 'pairing' | 'isSaving'>>;

export function SaveEntry({ pairing, isSaving }: SaveEntryProperties) {
  return (
    <>
      <Button type="primary" htmlType="submit" size="large" block loading={isSaving}>
        {pairing ? 'Pair with the bank’s transaction' : 'Add transaction'}
      </Button>
      {!pairing && (
        <Muted small>
          In an account the bank sends transactions for, it waits on the home page until the bank’s one arrives, then the two become one:
          the bank’s amount and date, with the payee and category you chose.
        </Muted>
      )}
    </>
  );
}
