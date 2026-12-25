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

/** An amount of money, red when negative and green when positive. */
export function Amount({ value, currency, strong }: { value: Minor; currency?: string; strong?: boolean }) {
  return (
    <Typography.Text type={amountType(value)} strong={strong} style={{ whiteSpace: 'nowrap' }}>
      {money(value, currency)}
    </Typography.Text>
  );
}

/** Quieter text, for help and details. */
export function Muted({ children, small }: { children: ReactNode; small?: boolean }) {
  return (
    <Typography.Text type="secondary" style={small ? { fontSize: 12 } : undefined}>
      {children}
    </Typography.Text>
  );
}

export interface FieldProps {
  label: ReactNode;
  /** Help shown under the field. */
  description?: ReactNode;
  /** A problem with what's in it, shown under the field. */
  error?: ReactNode;
  required?: boolean;
  width?: number | string;
  style?: CSSProperties;
}

/** A field with its label above and help or a problem below. */
export function Field({
  label,
  description,
  error,
  required,
  width,
  style,
  children,
}: FieldProps & { children: (id: string) => ReactNode }) {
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

/** A labelled text field. */
export function TextField({
  value,
  onChange,
  type,
  placeholder,
  disabled,
  inputMode,
  maxLength,
  ...field
}: FieldProps & {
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
          type={type}
          value={value}
          placeholder={placeholder}
          disabled={disabled}
          inputMode={inputMode}
          maxLength={maxLength}
          required={field.required}
          status={field.error ? 'error' : undefined}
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

/** A labelled drop-down list. */
export function SelectField<T extends string>({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  showSearch,
  ...field
}: FieldProps & {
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
          value={value ?? undefined}
          options={options}
          placeholder={placeholder}
          disabled={disabled}
          showSearch={showSearch ? { optionFilterProp: 'label' } : undefined}
          onChange={onChange}
          style={{ width: '100%' }}
        />
      )}
    </Field>
  );
}

/** A button that looks like what it holds, such as an amount you can press. */
export function PlainButton({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  // Popovers add a class of their own while open, which mustn't drop ours.
  return <button type="button" className={className ? `plain-button ${className}` : 'plain-button'} {...props} />;
}

/** What does something of its own when pressed, so a row it's in doesn't act too. */
const CONTROLS = 'a, button, input, label, .ant-select';

/**
 * Makes pressing a row, anywhere without a control of its own, do something,
 * such as tick its checkbox: spread onto the row. `except` picks out any
 * other parts to leave alone.
 */
export function pressableRow(onPress: () => void, except?: string) {
  return {
    'data-pressable': true,
    onClick: (event: MouseEvent<HTMLElement>) => {
      const target = event.target as Element;
      // React also passes on presses in menus, popovers and panels the row opened, which aren't in it.
      if (!event.currentTarget.contains(target) || target.closest(except ? `${CONTROLS}, ${except}` : CONTROLS)) return;
      // Selecting text to copy it ends in a click too.
      if (String(window.getSelection()) !== '') return;
      onPress();
    },
  };
}

/** A labelled on/off switch, with help under it. */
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
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
      <Switch id={id} checked={checked} disabled={disabled} onChange={onChange} style={{ marginTop: 2 }} />
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <label htmlFor={id}>{label}</label>
        {description && <Muted small>{description}</Muted>}
      </div>
    </div>
  );
}

/** A labelled number field. */
export function NumberField({
  value,
  onChange,
  min,
  max,
  precision,
  prefix,
  ...field
}: FieldProps & {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  precision?: number;
  prefix?: string;
}) {
  // What's being typed, until it's left. A value that comes back between two digits, once it's
  // saved, would be written out as £5.00 with the next digit put on the end of that.
  const [typed, setTyped] = useState<number | null>(null);
  return (
    <Field {...field}>
      {(id) => (
        <InputNumber
          id={id}
          value={typed ?? value}
          min={min}
          max={max}
          precision={precision}
          inputMode={precision === 0 ? 'numeric' : 'decimal'}
          prefix={prefix}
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

const labelledTables = new Map<string, { table: (props: TableHTMLAttributes<HTMLTableElement>) => ReactNode }>();

/** Gives an Ant Design table an accessible name: pass as its `components`. */
export function tableLabel(label: string) {
  let components = labelledTables.get(label);
  if (!components) {
    components = { table: (props) => <table {...props} aria-label={label} /> };
    labelledTables.set(label, components);
  }
  return components;
}

/** A page's heading, with anything that goes on its right. */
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

/** Gives each row of an Ant Design table a test id: pass as its `onRow`. */
export const rowTestId =
  <T,>(id: (record: T) => string) =>
  (record: T) =>
    ({ 'data-testid': id(record) }) as HTMLAttributes<HTMLElement>;

/** A card's title, as a heading so it can be found and jumped to. */
export function CardTitle({ children }: { children: ReactNode }) {
  return (
    <Typography.Title level={3} style={{ margin: 0, fontSize: 16 }}>
      {children}
    </Typography.Title>
  );
}
