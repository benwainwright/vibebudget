import { TextField, type TextFieldProperties } from './TextField.tsx';

type MoneyFieldProperties = Omit<TextFieldProperties, 'prefix' | 'inputMode' | 'type' | 'maxLength'>;

export function MoneyField({ placeholder = '0.00', ...field }: MoneyFieldProperties) {
  return <TextField {...field} placeholder={placeholder} inputMode="decimal" prefix="£" />;
}
