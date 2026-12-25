import { definedOnly } from '@budget/core';
import type { Minor } from '@budget/core';
import { Input, InputNumber, Select, Switch, Typography } from 'antd';
import {
  useId,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type HTMLAttributes,
  type MouseEvent,
  type ReactNode,
  type TableHTMLAttributes,
} from 'react';
import { amountType, money } from './format.ts';

export function Amount({ value, currency, strong }: { value: Minor; currency?: string; strong?: boolean }) {
  return (
    <Typography.Text type={amountType(value)} {...definedOnly({ strong })} style={{ whiteSpace: 'nowrap' }}>
      {money(value, currency)}
    </Typography.Text>
  );
}

export function Muted({ children, small }: { children: ReactNode; small?: boolean }) {
  return (
    <Typography.Text type="secondary" {...definedOnly({ style: small ? { fontSize: 12 } : undefined })}>
      {children}
    </Typography.Text>
  );
}

export interface FieldProperties {
  label: ReactNode;
  description?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  width?: number | string;
  style?: CSSProperties;
}

export function Field({
  label,
  description,
  error,
  required,
  width,
  style,
  children,
}: FieldProperties & { children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width, ...style }}>
      <label htmlFor={id} style={{ fontWeight: 500, fontSize: 14 }}>
        {label}
        {required && <span aria-hidden> *</span>}
      </label>
      {children(id)}
      {description && <Muted small>{description}</Muted>}
      {error && (
        <Typography.Text type="danger" style={{ fontSize: 12 }}>
          {error}
        </Typography.Text>
      )}
    </div>
  );
}

export function TextField({
  value,
  onChange,
  type,
  placeholder,
  disabled,
  inputMode,
  maxLength,
  ...field
}: FieldProperties & {
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  disabled?: boolean;
  inputMode?: 'decimal' | 'text';
  maxLength?: number;
}) {
  return (
    <Field {...field}>
      {(id) => (
        <Input
          id={id}
          {...definedOnly({
            type,
            placeholder,
            disabled,
            inputMode,
            maxLength,
            required: field.required,
            status: field.error ? 'error' : undefined,
          })}
          value={value}

          onChange={(event) => {
            onChange(event.currentTarget.value);
          }}
        />
      )}
    </Field>
  );
}

export interface Option<T extends string = string> {
  value: T;
  label: ReactNode;
}

export function SelectField<T extends string>({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  showSearch,
  ...field
}: FieldProperties & {
  value: T | null;
  onChange: (value: T | null) => void;
  options: (Option<T> | { label: ReactNode; options: Option<T>[] })[];
  placeholder?: string;
  disabled?: boolean;
  showSearch?: boolean;
}) {
  return (
    <Field {...field}>
      {(id) => (
        <Select<T>
          id={id}
          {...definedOnly({
            value: value ?? undefined,
            placeholder,
            disabled,
            showSearch: showSearch ? { optionFilterProp: 'label' } : undefined,
          })}
          options={options}

          onChange={onChange}
          style={{ width: '100%' }}
        />
      )}
    </Field>
  );
}

export function PlainButton({ className, ...properties }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={className ? `plain-button ${className}` : 'plain-button'} {...properties} />;
}

const CONTROLS = 'a, button, input, label, .ant-select';

export function pressableRow(onPress: () => void, except?: string) {
  return {
    'data-pressable': true,
    onClick: (event: MouseEvent<HTMLElement>) => {
      const target = event.target as Element;
      if (
        !event.currentTarget.contains(target) ||
        target.closest(except ? `${CONTROLS}, ${except}` : CONTROLS) ||
        String(globalThis.getSelection()) !== ''
      )
        return;
      onPress();
    },
  };
}

export function SwitchField({
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  label: ReactNode;
  description?: ReactNode;
  checked: boolean;
  onChange: (isChecked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
      <Switch id={id} checked={checked} {...definedOnly({ disabled })} onChange={onChange} style={{ marginTop: 2 }} />
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <label htmlFor={id}>{label}</label>
        {description && <Muted small>{description}</Muted>}
      </div>
    </div>
  );
}

export function NumberField({
  value,
  onChange,
  min,
  max,
  precision,
  prefix,
  ...field
}: FieldProperties & {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  precision?: number;
  prefix?: string;
}) {
  const [typed, setTyped] = useState<number | null>(null);
  return (
    <Field {...field}>
      {(id) => (
        <InputNumber
          id={id}
          value={typed ?? value}
          {...definedOnly({ min, max, precision, prefix })}

          inputMode={precision === 0 ? 'numeric' : 'decimal'}

          style={{ width: '100%' }}
          onChange={(next) => {
            if (typeof next !== 'number') return;
            setTyped(next);
            onChange(next);
          }}
          onBlur={() => {
            setTyped(null);
          }}
        />
      )}
    </Field>
  );
}

const labelledTables = new Map<string, { table: (properties: TableHTMLAttributes<HTMLTableElement>) => ReactNode }>();

export function tableLabel(label: string) {
  let components = labelledTables.get(label);
  if (!components) {
    components = { table: (properties) => <table {...properties} aria-label={label} /> };
    labelledTables.set(label, components);
  }
  return components;
}

export function PageHeader({ title, extra }: { title: ReactNode; extra?: ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <Typography.Title level={2} style={{ margin: 0 }}>
        {title}
      </Typography.Title>
      {extra && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{extra}</div>}
    </div>
  );
}

export const rowTestId =
  <T,>(id: (record: T) => string) =>
  (record: T) =>
    ({ 'data-testid': id(record) }) as HTMLAttributes<HTMLElement>;

export function CardTitle({ children }: { children: ReactNode }) {
  return (
    <Typography.Title level={3} style={{ margin: 0, fontSize: 16 }}>
      {children}
    </Typography.Title>
  );
}
