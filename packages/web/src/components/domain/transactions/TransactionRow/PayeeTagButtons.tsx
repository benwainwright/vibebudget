import type { RowContext } from './row-context.ts';
import { TagButton } from './TagButton.tsx';

interface PayeeTagButtonsProperties {
  readonly payee: string;
  readonly context: Pick<RowContext, 'payees' | 'onPayeeTag'>;
}

export function PayeeTagButtons({ payee, context }: PayeeTagButtonsProperties) {
  return context.payees
    .get(payee)
    ?.map((name) => (
      <TagButton key={name} name={name} label={`Show transactions with a payee tagged ${name}`} color="cyan" onPress={context.onPayeeTag} />
    ));
}
