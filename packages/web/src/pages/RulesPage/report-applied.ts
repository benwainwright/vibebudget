import { notifyInfo, notifySuccess } from '#src/notify/notify.ts';

type Counted = 'categorised' | 'recategorised' | 'renamed' | 'memos' | 'linked';

const transactions = (count: number) => `${String(count)} transaction${count === 1 ? '' : 's'}`;

export function reportApplied({
  categorised,
  recategorised,
  renamed,
  memos,
  linked,
}: Record<Counted, number>) {
  const done = [
    categorised > 0 && `categorised ${transactions(categorised)}`,
    recategorised > 0 && `changed the category of ${String(recategorised)}`,
    renamed > 0 && `renamed ${String(renamed)}`,
    memos > 0 && `set the memo of ${String(memos)}`,
    linked > 0 && `linked ${String(linked)} to scheduled payments`,
  ].filter((part) => part !== false);
  if (done.length === 0) {
    notifyInfo('No transactions needed changing');
    return;
  }
  const said = new Intl.ListFormat('en-GB').format(done);
  notifySuccess(said.charAt(0).toUpperCase() + said.slice(1));
}
